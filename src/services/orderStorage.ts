import { ExchangeOrder, OrderStatus } from '../types/crypto';
import { generateTxHash } from '../utils/validators';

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

export function saveOrder(order: ExchangeOrder): void {
  const orders = getStoredOrders();
  const index = orders.findIndex((o) => o.id === order.id);
  if (index >= 0) {
    orders[index] = order;
  } else {
    orders.unshift(order);
  }
  saveAllOrders(orders);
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
