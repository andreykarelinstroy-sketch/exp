export type CurrencyType = 'crypto' | 'fiat';
export type RateMode = 'fixed' | 'float';

export interface CurrencyNetwork {
  id: string;
  name: string;
  code: string;
  protocol: string;
  depositFee: number; // in coin units
  withdrawalFee: number;
  confirmationsRequired: number;
  estimatedMinutes: number;
  minAmount: number;
  maxAmount: number;
  depositAddressTemplate: string;
  requiresMemo?: boolean;
  memoLabel?: string;
  addressRegex: RegExp;
  addressHint: string;
  isCustomConfigured?: boolean;
}

export interface Currency {
  id: string;
  symbol: string;
  name: string;
  type: CurrencyType;
  iconBg: string;
  color: string;
  usdPrice: number;
  change24h: number;
  reserve: number;
  networks: CurrencyNetwork[];
  popular?: boolean;
}

export type OrderStatus =
  | 'waiting_deposit'
  | 'detected'
  | 'confirming'
  | 'exchanging'
  | 'sending'
  | 'completed'
  | 'expired'
  | 'cancelled';

export interface ExchangeOrder {
  id: string;
  createdAt: number;
  expiresAt: number;
  rateMode: RateMode;
  fromCurrencyId: string;
  fromNetworkId: string;
  fromAmount: number;
  toCurrencyId: string;
  toNetworkId: string;
  toAmount: number;
  exchangeRate: number; // toAmount / fromAmount
  networkFee: number;
  serviceFeePercent: number;
  depositAddress: string;
  depositMemo?: string;
  recipientAddress: string;
  recipientBankName?: string;
  recipientMemo?: string;
  contactEmail?: string;
  userId?: string; // ID of the client account if logged in
  status: OrderStatus;
  currentConfirmations: number;
  requiredConfirmations: number;
  depositTxHash?: string;
  payoutTxHash?: string;
  updatedAt: number;
}

export interface AmlCheckResult {
  address: string;
  network: string;
  riskScore: number; // 0 to 100
  riskLevel: 'clean' | 'low' | 'medium' | 'high';
  signals: {
    category: string;
    risk: 'low' | 'medium' | 'high' | 'safe';
    description: string;
  }[];
  checkedAt: number;
}
