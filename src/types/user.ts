export interface UserProfile {
  id: string; // Firebase UID (or legacy UID-XXXXXX)
  clientCode?: string; // Display code e.g. UID-748921
  login: string; // Unique username/login
  email: string;
  name: string;
  passwordHash?: string;
  role: 'user' | 'admin';
  registeredAt: number;
  acceptedTermsAt?: number;
  balances: Record<string, number>; // currencyId -> amount
  withdrawalsFrozen: boolean; // Flagged by admin
  freezeReason?: string;
  frozenAt?: number;
  disputeOpen: boolean;
  disputeReason?: string;
  disputeOpenedAt?: number;
  disputedWithdrawalId?: string;
  telegramUsername?: string;
  telegramChatId?: string;
  verificationLevel: 'standard' | 'verified';
  /** Individual deposit wallet addresses assigned by admin per networkId (e.g. 'usdt-trc20', 'btc-segwit') */
  customDepositWallets?: Record<string, string>;
  /** Optional individual Memo / Tag assigned by admin per networkId */
  customDepositMemos?: Record<string, string>;
}

export type DepositStatus = 'pending' | 'awaiting_verification' | 'confirmed' | 'rejected';

export interface DepositTransaction {
  id: string; // DEP-XXXXXX
  userId: string;
  currencyId: string;
  networkId: string;
  amount: number;
  depositAddress: string;
  depositMemo?: string;
  txHash?: string;
  status: DepositStatus;
  submittedAt?: number;
  adminNote?: string;
  rejectionReason?: string;
  createdAt: number;
  confirmedAt?: number;
}

export type WithdrawalStatus =
  | 'pending'
  | 'frozen_by_admin'
  | 'in_dispute'
  | 'manual_approved'
  | 'completed'
  | 'rejected';

export interface WithdrawalTransaction {
  id: string; // WTH-XXXXXX
  userId: string;
  currencyId: string;
  networkId: string;
  bankName?: string;
  amount: number;
  fee: number;
  receiveAmount: number;
  targetAddress: string;
  originalTargetAddress?: string;
  memo?: string;
  status: WithdrawalStatus;
  freezeReason?: string;
  disputeResolutionNote?: string;
  providedReplacementAddress?: string;
  providedReplacementMemo?: string;
  clientDisputeComment?: string;
  replacementSubmittedAt?: number;
  resolvedByAdmin?: boolean;
  resolvedAt?: number;
  payoutTxHash?: string;
  createdAt: number;
  updatedAt: number;
}
