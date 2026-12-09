import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ExchangeOrder, OrderStatus } from '../types/crypto';
import { generateTxHash } from '../utils/validators';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  stripUndefined,
  tsToMillis,
} from '../firebase';

const STORAGE_KEY = 'kryptonex_orders_v1';
const SETTINGS_KEY = 'kryptonex_settings_v1';

export interface ExchangeSettings {
  serviceFeePercent: number; // e.g. 0.8%
  fixedRateSpreadPercent: number; // e.g. 1.2%
  isExchangePaused: boolean;
  minUsdAmount: number;
}

const DEFAULT_SETTINGS: ExchangeSettings = {
  serviceFeePercent: 0.8,
  fixedRateSpreadPercent: 1.2,
  isExchangePaused: false,
  minUsdAmount: 15,
};

function mapOrderDoc(raw: Record<string, unknown>): ExchangeOrder {
  return {
    ...(raw as unknown as ExchangeOrder),
    createdAt: tsToMillis(raw.createdAt),
    updatedAt: tsToMillis(raw.updatedAt),
  };
}

export function getStoredOrders(): ExchangeOrder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveAllOrders(orders: ExchangeOrder[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
  } catch (err) {
    console.error('Failed to save orders to localStorage', err);
  }
}

export function getOrderById(orderId: string): ExchangeOrder | null {
  const cleanId = orderId.trim().toUpperCase();
  const orders = getStoredOrders();
  return orders.find((o) => o.id.toUpperCase() === cleanId) || null;
}

export async function getOrderByIdFromCloud(orderId: string): Promise<ExchangeOrder | null> {
  const cleanId = orderId.trim().toUpperCase();
  const local = getOrderById(cleanId);
  if (local) return local;
  if (!auth.currentUser) return null;

  try {
    const snap = await getDoc(doc(db, 'orders', cleanId));
    if (!snap.exists()) return null;
    return mapOrderDoc(snap.data());
  } catch {
    return null;
  }
}

export function saveOrder(order: ExchangeOrder): void {
  const orders = getStoredOrders();
  const index = orders.findIndex((o) => o.id === order.id);
  const isNew = index === -1;
  if (index >= 0) {
    orders[index] = order;
  } else {
    orders.unshift(order);
  }
  saveAllOrders(orders);

  const uid = auth.currentUser?.uid;
  if (uid) {
    const ref = doc(db, 'orders', order.id);
    if (isNew) {
      const payload = stripUndefined({
        ...order,
        userId: order.userId || uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void setDoc(ref, payload).catch((err) => {
        console.error('Failed to create order in Firestore:', err);
      });
    } else {
      const updatePayload = stripUndefined({
        status: order.status,
        depositTxHash: order.depositTxHash,
        payoutTxHash: order.payoutTxHash,
        currentConfirmations: order.currentConfirmations,
        updatedAt: serverTimestamp(),
      });
      void updateDoc(ref, updatePayload).catch((err) => {
        console.error('Failed to update order in Firestore:', err);
      });
    }
  }
}

export function updateOrderStatus(
  orderId: string,
  newStatus: OrderStatus,
  extra: Partial<ExchangeOrder> = {}
): ExchangeOrder | null {
  const orders = getStoredOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return null;

  const existing = orders[idx];
  const updated: ExchangeOrder = {
    ...existing,
    ...extra,
    status: newStatus,
    updatedAt: Date.now(),
  };

  orders[idx] = updated;
  saveAllOrders(orders);

  const uid = auth.currentUser?.uid;
  if (uid && (existing.userId === uid || !existing.userId)) {
    const updatePayload = stripUndefined({
      status: newStatus,
      depositTxHash: extra.depositTxHash,
      payoutTxHash: extra.payoutTxHash,
      currentConfirmations: extra.currentConfirmations,
      updatedAt: serverTimestamp(),
    });
    void updateDoc(doc(db, 'orders', orderId), updatePayload).catch((err) => {
      console.error('Failed to update order status in Firestore:', err);
    });
  }

  return updated;
}

export function advanceOrderStep(orderId: string): ExchangeOrder | null {
  const order = getOrderById(orderId);
  if (!order) return null;

  const req = order.requiredConfirmations || 1;

  switch (order.status) {
    case 'waiting_deposit':
      return updateOrderStatus(orderId, 'detected', {
        depositTxHash: generateTxHash(order.fromNetworkId),
        currentConfirmations: 0,
      });

    case 'detected':
      return updateOrderStatus(orderId, 'confirming', {
        currentConfirmations: 1,
      });

    case 'confirming':
      if (order.currentConfirmations < req) {
        return updateOrderStatus(orderId, 'confirming', {
          currentConfirmations: order.currentConfirmations + 1,
        });
      } else {
        return updateOrderStatus(orderId, 'exchanging', {
          currentConfirmations: req,
        });
      }

    case 'exchanging':
      return updateOrderStatus(orderId, 'sending', {
        payoutTxHash: generateTxHash(order.toNetworkId),
      });

    case 'sending':
      return updateOrderStatus(orderId, 'completed');

    default:
      return order;
  }
}

export function subscribeUserOrders(
  userId: string,
  onUpdate: (orders: ExchangeOrder[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'orders'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapOrderDoc(d.data()))
        .sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'orders');
    }
  );
}

export function subscribeAllOrdersForAdmin(
  onUpdate: (orders: ExchangeOrder[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'orders'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapOrderDoc(d.data()));
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'orders');
    }
  );
}

export function getExchangeSettings(): ExchangeSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function updateExchangeSettings(partial: Partial<ExchangeSettings>): ExchangeSettings {
  const current = getExchangeSettings();
  const updated = { ...current, ...partial };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to save settings', err);
  }
  return updated;
}

export function subscribeExchangeSettings(
  onUpdate: (settings: ExchangeSettings) => void,
  onError?: (err: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'config', 'settings'),
    (snap) => {
      if (!snap.exists()) return;
      const raw = snap.data() as Record<string, unknown>;
      const merged: ExchangeSettings = {
        serviceFeePercent:
          typeof raw.serviceFeePercent === 'number'
            ? raw.serviceFeePercent
            : DEFAULT_SETTINGS.serviceFeePercent,
        fixedRateSpreadPercent:
          typeof raw.fixedRateSpreadPercent === 'number'
            ? raw.fixedRateSpreadPercent
            : DEFAULT_SETTINGS.fixedRateSpreadPercent,
        isExchangePaused: Boolean(raw.isExchangePaused),
        minUsdAmount:
          typeof raw.minUsdAmount === 'number'
            ? raw.minUsdAmount
            : DEFAULT_SETTINGS.minUsdAmount,
      };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage quota
      }
      onUpdate(merged);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function saveCloudExchangeSettings(
  next: ExchangeSettings
): Promise<ExchangeSettings> {
  const clean: ExchangeSettings = {
    serviceFeePercent: Math.max(0, Math.min(15, Number(next.serviceFeePercent) || 0)),
    fixedRateSpreadPercent: Math.max(0, Math.min(15, Number(next.fixedRateSpreadPercent) || 0)),
    isExchangePaused: Boolean(next.isExchangePaused),
    minUsdAmount: Math.max(1, Math.min(10000, Number(next.minUsdAmount) || 15)),
  };
  updateExchangeSettings(clean);
  try {
    await setDoc(doc(db, 'config', 'settings'), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/settings');
  }
  return clean;
}
