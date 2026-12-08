import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, tsToMillis } from '../firebase';
import { Currency, CurrencyNetwork } from '../types/crypto';

export interface CustomCurrencyRecord {
  id: string;
  symbol: string;
  name: string;
  type: 'crypto' | 'fiat';
  iconBg: string;
  color: string;
  usdPrice: number;
  change24h: number;
  reserve: number;
  popular: boolean;
  networkName: string;
  networkCode: string;
  depositAddress: string;
  fee: number;
  minAmount: number;
  maxAmount: number;
  addressHint?: string;
  updatedAt: number;
}

function mapCustomCurrencyDoc(raw: Record<string, unknown>): CustomCurrencyRecord {
  return {
    id: String(raw.id || ''),
    symbol: String(raw.symbol || '').toUpperCase(),
    name: String(raw.name || ''),
    type: raw.type === 'fiat' ? 'fiat' : 'crypto',
    iconBg: String(raw.iconBg || '#10B981'),
    color: String(raw.color || '#10B981'),
    usdPrice: Number(raw.usdPrice || 1),
    change24h: Number(raw.change24h || 0),
    reserve: Number(raw.reserve || 0),
    popular: Boolean(raw.popular),
    networkName: String(raw.networkName || 'Mainnet'),
    networkCode: String(raw.networkCode || 'MAINNET'),
    depositAddress: String(raw.depositAddress || ''),
    fee: Number(raw.fee || 0),
    minAmount: Number(raw.minAmount || 1),
    maxAmount: Number(raw.maxAmount || 100000),
    addressHint: raw.addressHint ? String(raw.addressHint) : undefined,
    updatedAt: tsToMillis(raw.updatedAt),
  };
}

export function subscribeCustomCurrencies(
  onUpdate: (records: CustomCurrencyRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'customCurrencies'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => mapCustomCurrencyDoc(d.data())));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'customCurrencies');
    }
  );
}

export async function saveCustomCurrency(params: {
  id?: string;
  symbol: string;
  name: string;
  type: 'crypto' | 'fiat';
  iconBg: string;
  color: string;
  usdPrice: number;
  change24h: number;
  reserve: number;
  popular: boolean;
  networkName: string;
  networkCode: string;
  depositAddress: string;
  fee: number;
  minAmount: number;
  maxAmount: number;
  addressHint?: string;
}): Promise<CustomCurrencyRecord> {
  const cleanSymbol = params.symbol.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 16);
  const cleanId = (params.id || cleanSymbol.toLowerCase())
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .slice(0, 32);

  if (!cleanId || !cleanSymbol) {
    throw new Error('Укажите корректный тикер монеты (например, ECR).');
  }

  const minAmt = Math.max(0.0001, Number(params.minAmount) || 1);
  const maxAmt = Math.max(minAmt, Number(params.maxAmount) || 100000);

  const payload = {
    id: cleanId,
    symbol: cleanSymbol,
    name: params.name.trim().slice(0, 64) || cleanSymbol,
    type: params.type === 'fiat' ? 'fiat' : 'crypto',
    iconBg: params.iconBg.trim().slice(0, 32) || '#10B981',
    color: params.color.trim().slice(0, 32) || '#10B981',
    usdPrice: Math.max(0.000001, Number(params.usdPrice) || 1),
    change24h: Number(params.change24h) || 0,
    reserve: Math.max(0, Number(params.reserve) || 0),
    popular: Boolean(params.popular),
    networkName: params.networkName.trim().slice(0, 64) || `${cleanSymbol} Network`,
    networkCode: params.networkCode.trim().toUpperCase().slice(0, 24) || cleanSymbol,
    depositAddress: params.depositAddress.trim().slice(0, 200),
    fee: Math.max(0, Number(params.fee) || 0),
    minAmount: minAmt,
    maxAmount: maxAmt,
    addressHint:
      (params.addressHint || `Адрес кошелька ${params.name.trim() || cleanSymbol} (${cleanSymbol})`)
        .trim()
        .slice(0, 160),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'customCurrencies', cleanId), payload);
    return {
      ...payload,
      type: payload.type as 'crypto' | 'fiat',
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `customCurrencies/${cleanId}`);
  }
}

export async function deleteCustomCurrency(currencyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customCurrencies', currencyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customCurrencies/${currencyId}`);
  }
}

export function customRecordToCurrency(
  record: CustomCurrencyRecord,
  existing?: Currency
): Currency {
  const safeNetCode = record.networkCode.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'mainnet';
  const customNetwork: CurrencyNetwork = {
    id: existing?.networks[0]?.id || `${record.id}-${safeNetCode}`,
    name: record.networkName,
    code: record.networkCode,
    protocol: record.networkName,
    depositFee: record.fee,
    withdrawalFee: record.fee,
    confirmationsRequired: 1,
    estimatedMinutes: 2,
    minAmount: record.minAmount,
    maxAmount: record.maxAmount,
    depositAddressTemplate: record.depositAddress,
    addressRegex: existing?.networks[0]?.addressRegex || /^[a-zA-Z0-9._+\-:\s]{6,120}$/,
    addressHint: record.addressHint || `Адрес кошелька ${record.name} (${record.symbol})`,
    isCustomConfigured: true,
  };

  return {
    id: record.id,
    symbol: record.symbol,
    name: record.name,
    type: record.type,
    iconBg: record.iconBg,
    color: record.color,
    usdPrice: record.usdPrice,
    change24h: record.change24h,
    reserve: record.reserve,
    popular: record.popular,
    networks: [customNetwork],
  };
}

export function mergeCurrenciesWithCustom(
  baseCurrencies: Currency[],
  customRecords: CustomCurrencyRecord[]
): Currency[] {
  const customMap = new Map(customRecords.map((r) => [r.id, r]));
  const merged = baseCurrencies.map((base) => {
    const override = customMap.get(base.id);
    if (!override) return base;
    customMap.delete(base.id);
    return customRecordToCurrency(override, base);
  });

  const added = Array.from(customMap.values()).map((rec) => customRecordToCurrency(rec));
  return [...added, ...merged];
}
