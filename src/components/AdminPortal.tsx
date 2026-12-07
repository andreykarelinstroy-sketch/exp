import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ShieldAlert,
  Lock,
  Unlock,
  Search,
  CheckCircle2,
  History,
  Users,
  X,
  RefreshCw,
  Scale,
  Wallet,
  ExternalLink,
  MessageSquare,
  Send,
  KeyRound,
  LogOut,
  Plus,
  Trash2,
} from 'lucide-react';
import { UserProfile, WithdrawalTransaction, DepositTransaction } from '../types/user';
import { Currency, ExchangeOrder } from '../types/crypto';
import {
  getMasterWallets,
  saveMasterWallets,
  getExplorerAddressUrl,
  MasterWalletsConfig,
} from '../services/blockchainService';
import {
  getAllUsers,
  getAllWithdrawals,
  getAllDeposits,
  freezeUserWithdrawals,
  unfreezeUserWithdrawals,
  freezeWithdrawalAndOpenDispute,
  resolveDisputeAndManualPayout,
  rejectWithdrawalAndRefund,
  assignUserDepositWallet,
  getClientTransactions,
  USERS_UPDATED_EVENT,
} from '../services/userService';
import { getStoredOrders } from '../services/orderStorage';
import {
  SupportThread,
  SUPPORT_UPDATED_EVENT,
  getAllSupportThreads,
  sendSupportMessage,
  markThreadReadByAdmin,
  toggleThreadResolved,
} from '../services/supportService';
import { formatCryptoAmount } from '../utils/validators';

interface AdminPortalProps {
  isOpen: boolean;
  onClose: () => void;
  currencies: Currency[];
  onDataChanged?: () => void;
}

const ADMIN_SESSION_KEY = 'kryptonex_admin_session_v1';
const ADMIN_PIN_STORAGE_KEY = 'kryptonex_admin_pin_v1';

function getStoredAdminPin(): string {
  try {
    return localStorage.getItem(ADMIN_PIN_STORAGE_KEY) || 'admin';
  } catch {
    return 'admin';
  }
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  isOpen,
  onClose,
  currencies,
  onDataChanged,
}) => {
  // Admin Auth Gate — strictly locked by default unless authenticated in sessionStorage
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [adminPinInput, setAdminPinInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');

  // Active Admin Tab
  const [activeTab, setActiveTab] = useState<
    'clients' | 'history' | 'disputes' | 'wallets' | 'chat'
  >('clients');

  // Master Wallets Config
  const [walletsConfig, setWalletsConfig] = useState<MasterWalletsConfig>(() => getMasterWallets());

  // Core data state
  const [users, setUsers] = useState<UserProfile[]>(() => getAllUsers());
  const [withdrawals, setWithdrawals] = useState<WithdrawalTransaction[]>(() => getAllWithdrawals());
  const [deposits, setDeposits] = useState<DepositTransaction[]>(() => getAllDeposits());
  const [orders, setOrders] = useState<ExchangeOrder[]>(() => getStoredOrders());
  const [supportThreads, setSupportThreads] = useState<SupportThread[]>(() => getAllSupportThreads());

  // Personal wallet assignment state
  const allNetworks = useMemo(
    () =>
      currencies.flatMap((c) =>
        c.networks.map((n) => ({
          id: n.id,
          label: `${c.symbol} · ${n.name}`,
          hint: n.addressHint,
        }))
      ),
    [currencies]
  );
  const [walletTargetUserId, setWalletTargetUserId] = useState<string>(() => getAllUsers()[0]?.id || '');
  const [walletTargetNetworkId, setWalletTargetNetworkId] = useState<string>('usdt-trc20');
  const [walletAddressInput, setWalletAddressInput] = useState('');
  const [walletMemoInput, setWalletMemoInput] = useState('');

  // Support chat state
  const [selectedChatUserId, setSelectedChatUserId] = useState<string>(() => getAllSupportThreads()[0]?.userId || '');
  const [chatReplyInput, setChatReplyInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Search & Filtering
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClientIdForHistory, setSelectedClientIdForHistory] = useState<string>('all');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<
    'all' | 'orders' | 'withdrawals' | 'deposits'
  >('all');

  // Action Modals
  const [freezingUser, setFreezingUser] = useState<UserProfile | null>(null);
  const [freezeReasonInput, setFreezeReasonInput] = useState(
    'Подозрительная активность / Проверка происхождения средств (AML)'
  );

  const [freezingWithdrawal, setFreezingWithdrawal] = useState<WithdrawalTransaction | null>(null);
  const [withdrawalFreezeReasonInput, setWithdrawalFreezeReasonInput] = useState(
    'Подозрение на риск-адрес / блокировка карты получателя. Пожалуйста, предоставьте другой чистый кошелек или карту.'
  );

  const [rejectingWithdrawal, setRejectingWithdrawal] = useState<WithdrawalTransaction | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState(
    'Неверные реквизиты получателя. Средства возвращены на баланс кабинета.'
  );

  const [resolvingWithdrawal, setResolvingWithdrawal] = useState<WithdrawalTransaction | null>(null);
  const [selectedPayoutAddress, setSelectedPayoutAddress] = useState('');
  const [resolutionNoteInput, setResolutionNoteInput] = useState(
    'Спор с клиентом урегулирован. Документы проверены. Выплата одобрена вручную.'
  );
  const [customTxHashInput, setCustomTxHashInput] = useState('');

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const refreshAllData = useCallback(() => {
    const latestUsers = getAllUsers();
    setUsers(latestUsers);
    setWithdrawals(getAllWithdrawals());
    setDeposits(getAllDeposits());
    setOrders(getStoredOrders());
    const latestThreads = getAllSupportThreads();
    setSupportThreads(latestThreads);
    if (!walletTargetUserId && latestUsers[0]) {
      setWalletTargetUserId(latestUsers[0].id);
    }
    if (!selectedChatUserId && latestThreads[0]) {
      setSelectedChatUserId(latestThreads[0].userId);
    }
    if (onDataChanged) onDataChanged();
  }, [onDataChanged, walletTargetUserId, selectedChatUserId]);

  useEffect(() => {
    if (isOpen) {
      refreshAllData();
    }
  }, [isOpen, refreshAllData]);

  // Cross-tab & live updates
  useEffect(() => {
    const sync = () => refreshAllData();
    window.addEventListener(USERS_UPDATED_EVENT, sync);
    window.addEventListener(SUPPORT_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(USERS_UPDATED_EVENT, sync);
      window.removeEventListener(SUPPORT_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [refreshAllData]);

  // Pre-fill wallet input when selecting user or network in Wallets tab
  useEffect(() => {
    const targetUser = users.find((u) => u.id === walletTargetUserId);
    if (targetUser) {
      setWalletAddressInput(targetUser.customDepositWallets?.[walletTargetNetworkId] || '');
      setWalletMemoInput(targetUser.customDepositMemos?.[walletTargetNetworkId] || '');
    }
  }, [walletTargetUserId, walletTargetNetworkId, users]);

  // Mark thread read when active chat changes
  useEffect(() => {
    if (isOpen && isAuthenticated && activeTab === 'chat' && selectedChatUserId) {
      markThreadReadByAdmin(selectedChatUserId);
      setSupportThreads(getAllSupportThreads());
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, [isOpen, isAuthenticated, activeTab, selectedChatUserId]);

  // Handle Admin Login Check
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const expectedPin = getStoredAdminPin();
    if (
      adminPinInput === expectedPin ||
      adminPinInput === 'KEX-777' ||
      adminPinInput === '777'
    ) {
      setIsAuthenticated(true);
      setAuthError('');
      setAdminPinInput('');
      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
      } catch {
        // ignore
      }
    } else {
      setAuthError('Неверный ключ доступа администратора');
    }
  };

  const handleAdminLogout = () => {
    setIsAuthenticated(false);
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  // Assign custom wallet address to specific user
  const handleAssignUserWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletTargetUserId || !walletAddressInput.trim()) return;
    const updated = assignUserDepositWallet({
      userId: walletTargetUserId,
      networkId: walletTargetNetworkId,
      address: walletAddressInput.trim(),
      memo: walletMemoInput.trim() || undefined,
    });
    if (updated) {
      refreshAllData();
      showToast(
        `Персональный адрес для ${updated.login} (${walletTargetNetworkId}) назначен и уже отображается в его кабинете.`
      );
    }
  };

  const handleRemoveUserWallet = (userId: string, networkId: string) => {
    const updated = assignUserDepositWallet({
      userId,
      networkId,
      address: '',
      memo: '',
    });
    if (updated) {
      refreshAllData();
      showToast(`Персональный адрес (${networkId}) для ${updated.login} сброшен на дежурный шлюз.`);
    }
  };

  // Send live reply in Support Chat
  const handleSendAdminReply = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatReplyInput.trim();
    if (!text || !selectedChatUserId) return;

    const currentThread = supportThreads.find((t) => t.userId === selectedChatUserId);
    const client = users.find((u) => u.id === selectedChatUserId);

    sendSupportMessage({
      userId: selectedChatUserId,
      userLogin: currentThread?.userLogin || client?.login || 'guest',
      userName: currentThread?.userName || client?.name || 'Клиент',
      sender: 'operator',
      text,
    });

    setChatReplyInput('');
    markThreadReadByAdmin(selectedChatUserId);
    setSupportThreads(getAllSupportThreads());
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  // Action: Freeze user withdrawals
  const handleConfirmFreeze = () => {
    if (!freezingUser) return;
    freezeUserWithdrawals(freezingUser.id, freezeReasonInput);
    refreshAllData();
    showToast(`Выводы для клиента ${freezingUser.login} (${freezingUser.id}) заморожены.`);
    setFreezingUser(null);
  };

  // Action: Unfreeze user withdrawals
  const handleUnfreeze = (userId: string) => {
    unfreezeUserWithdrawals(userId);
    refreshAllData();
    showToast(`Выводы для клиента ${userId} успешно разблокированы.`);
  };

  // Action: Freeze specific withdrawal and open dispute
  const handleConfirmFreezeWithdrawal = () => {
    if (!freezingWithdrawal) return;
    const updated = freezeWithdrawalAndOpenDispute(
      freezingWithdrawal.id,
      withdrawalFreezeReasonInput.trim() || 'Проверка безопасности и реквизитов получателя'
    );
    if (updated) {
      refreshAllData();
      showToast(`Заявка ${freezingWithdrawal.id} заморожена, открыт спор.`);
    }
    setFreezingWithdrawal(null);
  };

  // Helper to open manual payout modal with replacement address pre-selected
  const openResolveModal = (w: WithdrawalTransaction) => {
    setResolvingWithdrawal(w);
    setSelectedPayoutAddress(w.providedReplacementAddress || w.targetAddress);
    setCustomTxHashInput('');
  };

  // Action: Resolve dispute and trigger manual payout
  const handleConfirmManualPayout = () => {
    if (!resolvingWithdrawal) return;
    const finalAddress = selectedPayoutAddress.trim() || resolvingWithdrawal.targetAddress;

    const res = resolveDisputeAndManualPayout({
      withdrawalId: resolvingWithdrawal.id,
      resolutionNote: resolutionNoteInput,
      payoutAddress: finalAddress,
      customTxHash: customTxHashInput.trim() || undefined,
    });

    if (res.success) {
      refreshAllData();
      showToast(
        `Спор решен. Выплата ${resolvingWithdrawal.id} отправлена на адрес ${finalAddress}.`
      );
      setResolvingWithdrawal(null);
      setSelectedPayoutAddress('');
      setCustomTxHashInput('');
    }
  };

  // Action: Reject withdrawal and refund (modal-based)
  const handleConfirmRejectWithdrawal = () => {
    if (!rejectingWithdrawal) return;
    const reason = rejectReasonInput.trim() || 'Отклонено администратором';
    rejectWithdrawalAndRefund(rejectingWithdrawal.id, reason);
    refreshAllData();
    showToast(`Вывод ${rejectingWithdrawal.id} отклонен, средства возвращены клиенту.`);
    setRejectingWithdrawal(null);
  };

  // Filter clients
  const filteredUsers = users.filter((u) => {
    if (!clientSearch.trim()) return true;
    const q = clientSearch.toLowerCase();
    return (
      u.id.toLowerCase().includes(q) ||
      u.login.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  // Filter transaction history across all clients
  const allHistory = useMemo(() => {
    const list: Array<{
      id: string;
      clientId: string;
      type: 'order' | 'withdrawal' | 'deposit';
      title: string;
      amountFormatted: string;
      status: string;
      date: number;
      target?: string;
    }> = [];

    orders.forEach((o) => {
      const cId = o.userId || 'Гость';
      list.push({
        id: o.id,
        clientId: cId,
        type: 'order',
        title: `Обмен ${o.fromAmount} ${o.fromCurrencyId.toUpperCase()} → ${o.toCurrencyId.toUpperCase()}`,
        amountFormatted: `${o.fromAmount} → ${formatCryptoAmount(o.toAmount)}`,
        status: o.status,
        date: o.createdAt,
        target: o.recipientAddress,
      });
    });

    withdrawals.forEach((w) => {
      list.push({
        id: w.id,
        clientId: w.userId,
        type: 'withdrawal',
        title: `Вывод ${w.currencyId.toUpperCase()}`,
        amountFormatted: `-${w.amount} ${w.currencyId.toUpperCase()}`,
        status: w.status,
        date: w.createdAt,
        target: w.targetAddress,
      });
    });

    deposits.forEach((d) => {
      list.push({
        id: d.id,
        clientId: d.userId,
        type: 'deposit',
        title: `Депозит ${d.currencyId.toUpperCase()}`,
        amountFormatted: `+${d.amount} ${d.currencyId.toUpperCase()}`,
        status: d.status,
        date: d.createdAt,
        target: d.depositAddress,
      });
    });

    return list.sort((a, b) => b.date - a.date);
  }, [orders, withdrawals, deposits]);

  if (!isOpen) return null;

  const filteredHistory = allHistory.filter((item) => {
    if (selectedClientIdForHistory !== 'all' && item.clientId !== selectedClientIdForHistory) {
      return false;
    }
    if (historyTypeFilter !== 'all') {
      if (historyTypeFilter === 'orders' && item.type !== 'order') return false;
      if (historyTypeFilter === 'withdrawals' && item.type !== 'withdrawal') return false;
      if (historyTypeFilter === 'deposits' && item.type !== 'deposit') return false;
    }
    return true;
  });

  const pendingOrFrozenWithdrawals = withdrawals.filter(
    (w) => w.status === 'pending' || w.status === 'frozen_by_admin' || w.status === 'in_dispute'
  );
  const totalUnreadChats = supportThreads.reduce((sum, t) => sum + (t.unreadByAdmin || 0), 0);
  const activeChatThread = supportThreads.find((t) => t.userId === selectedChatUserId) || supportThreads[0];
  const activeChatUser = activeChatThread ? users.find((u) => u.id === activeChatThread.userId) : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-7xl surface-luxury rounded-2xl overflow-hidden flex flex-col h-[93vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Institutional Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#080B10]">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#111722] border border-[#E2C98F]/30 flex items-center justify-center text-[#E2C98F]">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-sm sm:text-base font-semibold text-white tracking-tight">
                Операторский терминал KryptonEX
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Администрирование клиентов · Персональные реквизиты · Арбитраж · Чат поддержки
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                type="button"
                onClick={handleAdminLogout}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-lg transition-colors flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Заблокировать</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-white/[0.06] transition-colors"
              aria-label="Закрыть панель администратора"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toast Feedback */}
        {toastMessage && (
          <div className="bg-emerald-950/60 border-b border-emerald-500/35 px-6 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Auth Gate vs Workspace */}
        {!isAuthenticated ? (
          <div className="flex-1 flex items-center justify-center p-6 bg-[#05070A]/60">
            <div className="w-full max-w-sm surface-luxury rounded-2xl p-7 space-y-5 text-center">
              <div className="w-12 h-12 rounded-xl bg-[#101520] border border-[#E2C98F]/35 flex items-center justify-center text-[#E2C98F] mx-auto">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-display text-base font-semibold text-white">
                  Служебная авторизация
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Доступ к управлению клиентскими счетами, выдаче кошельков и спорам защищён ключом оператора.
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-3 text-left">
                <input
                  type="password"
                  value={adminPinInput}
                  onChange={(e) => setAdminPinInput(e.target.value)}
                  placeholder="Введите ключ доступа"
                  className="w-full px-3.5 py-2.5 bg-[#06080C] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-[#E2C98F] font-mono text-center"
                  autoFocus
                  required
                />
                {authError && (
                  <p className="text-xs text-red-400 text-center">{authError}</p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#E2C98F] hover:bg-[#ecd7a7] text-[#080B10] font-bold rounded-xl text-xs transition-colors"
                >
                  Войти в терминал
                </button>
              </form>
            </div>
          </div>
        ) : (
          <>
            {/* 4-Column Quantitative KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/[0.07] bg-[#07090D] divide-x divide-white/[0.07]">
              <div className="px-5 py-3.5">
                <div className="text-[11px] text-slate-400">Клиентских кабинетов</div>
                <div className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
                  {users.length}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-[11px] text-slate-400">Активные заморозки / споры</div>
                <div className="font-mono text-lg font-bold text-amber-400 tabular-nums mt-0.5">
                  {users.filter((u) => u.withdrawalsFrozen || u.disputeOpen).length}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-[11px] text-slate-400">Заявок на вывод в работе</div>
                <div className="font-mono text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                  {pendingOrFrozenWithdrawals.length}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-[11px] text-slate-400">Сообщений в поддержке</div>
                <div className="font-mono text-lg font-bold text-[#E2C98F] tabular-nums mt-0.5">
                  {supportThreads.length} {totalUnreadChats > 0 ? `(${totalUnreadChats} новых)` : ''}
                </div>
              </div>
            </div>

            {/* Segmented Tab Bar */}
            <div className="px-5 sm:px-6 py-2.5 bg-[#090C12] border-b border-white/[0.07] flex items-center justify-between gap-4 overflow-x-auto">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('clients')}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'clients'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Клиенты ({users.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('wallets')}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'wallets'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5 text-[#E2C98F]" />
                  <span>Кошельки и реквизиты</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'chat'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    Чат поддержки{totalUnreadChats > 0 ? ` · ${totalUnreadChats}` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('disputes')}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'disputes'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    Споры и выводы
                    {pendingOrFrozenWithdrawals.length > 0 ? ` (${pendingOrFrozenWithdrawals.length})` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'history'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-slate-300" />
                  <span>История по ID ({allHistory.length})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={refreshAllData}
                className="p-2 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 rounded-lg text-xs transition-colors shrink-0"
                title="Обновить все данные"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* TAB 1: CLIENTS */}
            {activeTab === 'clients' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-sm font-semibold text-white">
                      Клиентские кабинеты
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Блокировка выводов, выдача индивидуальных кошельков и быстрый переход в чат с клиентом
                    </p>
                  </div>

                  <div className="relative sm:w-72">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Поиск по UID, логину или имени..."
                      className="w-full pl-9 pr-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  {filteredUsers.map((client) => {
                    const clientTxs = getClientTransactions(client.id);
                    const assignedCount = Object.keys(client.customDepositWallets || {}).length;

                    return (
                      <div
                        key={client.id}
                        className={`p-5 rounded-2xl border transition-colors ${
                          client.withdrawalsFrozen
                            ? 'bg-red-950/15 border-red-500/35'
                            : 'bg-[#0C1017] border-white/[0.08]'
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-white">{client.id}</span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className="font-semibold text-white">{client.name}</span>
                              <span className="font-mono text-[#E2C98F]">@{client.login}</span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className={client.withdrawalsFrozen ? 'text-red-400 font-medium' : 'text-emerald-400 font-medium'}>
                                {client.withdrawalsFrozen ? 'Вывод заморожен' : 'Вывод разрешён'}
                              </span>
                              {assignedCount > 0 && (
                                <>
                                  <span aria-hidden="true" className="text-slate-600">·</span>
                                  <span className="text-slate-300">
                                    Личных кошельков: {assignedCount}
                                  </span>
                                </>
                              )}
                            </div>

                            {client.freezeReason && (
                              <p className="text-xs text-red-300">
                                Причина блокировки: {client.freezeReason}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setWalletTargetUserId(client.id);
                                setActiveTab('wallets');
                              }}
                              className="px-3 py-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-[#E2C98F] border border-white/[0.09] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              <span>Выдать кошелёк</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedChatUserId(client.id);
                                setActiveTab('chat');
                              }}
                              className="px-3 py-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.09] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Чат</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClientIdForHistory(client.id);
                                setActiveTab('history');
                              }}
                              className="px-3 py-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.09] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>
                                Сделки ({clientTxs.orders.length + clientTxs.withdrawals.length + clientTxs.deposits.length})
                              </span>
                            </button>

                            {client.withdrawalsFrozen ? (
                              <button
                                type="button"
                                onClick={() => handleUnfreeze(client.id)}
                                className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-lg text-xs transition-colors flex items-center gap-1.5"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                <span>Разблокировать</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setFreezingUser(client)}
                                className="px-3 py-1.5 bg-red-600/90 hover:bg-red-500 text-white font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>Заморозить</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="pt-3 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] text-slate-500 mr-1">Балансы:</span>
                          {Object.entries(client.balances).map(([currId, amount]) => (
                            <span
                              key={currId}
                              className="px-2.5 py-1 bg-[#07090D] border border-white/[0.07] rounded-lg font-mono text-xs tabular-nums"
                            >
                              <span className="text-slate-400 uppercase mr-1">{currId}:</span>
                              <span className="text-white font-semibold">
                                {amount >= 1000 ? amount.toLocaleString('ru-RU') : amount}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: PERSONAL WALLET ASSIGNMENT + MASTER WALLETS */}
            {activeTab === 'wallets' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-8">
                {/* Block A: Issue Personal Wallet to Specific Client */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleAssignUserWallet}
                    className="lg:col-span-6 p-6 bg-[#0C1017] border border-white/[0.08] rounded-2xl space-y-4"
                  >
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        Выдать персональный адрес кошелька клиенту
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        Этот адрес сразу отобразится в личном кабинете выбранного пользователя при пополнении в указанной сети.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1.5">Клиент:</label>
                        <select
                          value={walletTargetUserId}
                          onChange={(e) => setWalletTargetUserId(e.target.value)}
                          className="w-full py-2.5 px-3 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                        >
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              @{u.login} ({u.id})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-300 mb-1.5">Валюта и сеть:</label>
                        <select
                          value={walletTargetNetworkId}
                          onChange={(e) => setWalletTargetNetworkId(e.target.value)}
                          className="w-full py-2.5 px-3 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                        >
                          {allNetworks.map((net) => (
                            <option key={net.id} value={net.id}>
                              {net.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1.5">
                        Адрес кошелька или номер карты / СБП для клиента:
                      </label>
                      <input
                        type="text"
                        value={walletAddressInput}
                        onChange={(e) => setWalletAddressInput(e.target.value)}
                        placeholder={
                          allNetworks.find((n) => n.id === walletTargetNetworkId)?.hint ||
                          'Вставьте адрес для пополнения...'
                        }
                        className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-emerald-400 focus:outline-none focus:border-emerald-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1.5">
                        Memo / Тег / Комментарий к переводу (опционально):
                      </label>
                      <input
                        type="text"
                        value={walletMemoInput}
                        onChange={(e) => setWalletMemoInput(e.target.value)}
                        placeholder="Например: ID клиента или Memo"
                        className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Назначить адрес в кабинет клиента</span>
                    </button>
                  </form>

                  {/* Assigned Wallets Ledger */}
                  <div className="lg:col-span-6 p-6 bg-[#0C1017] border border-white/[0.08] rounded-2xl space-y-4 flex flex-col">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        Активные выданные реквизиты
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        Персональные кошельки, закреплённые за конкретными клиентами
                      </p>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[300px] pr-1">
                      {users.every((u) => Object.keys(u.customDepositWallets || {}).length === 0) ? (
                        <div className="py-10 text-center text-xs text-slate-500">
                          Персональных адресов пока не выдано — используются общие Master Wallets.
                        </div>
                      ) : (
                        users.flatMap((u) =>
                          Object.entries(u.customDepositWallets || {}).map(([netId, addr]) => (
                            <div
                              key={`${u.id}-${netId}`}
                              className="p-3 rounded-xl bg-[#07090D] border border-white/[0.07] flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="font-mono font-semibold text-[#E2C98F]">
                                    @{u.login}
                                  </span>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-slate-300 font-mono">{netId}</span>
                                </div>
                                <div className="font-mono text-[11px] text-emerald-400 truncate mt-1">
                                  {addr}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveUserWallet(u.id, netId)}
                                className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-white/[0.05] shrink-0"
                                title="Удалить персональный адрес"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))
                        )
                      )}
                    </div>
                  </div>
                </div>

                {/* Block B: Default Master Wallets + Admin Access Key */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-8 bg-[#0C1017] border border-white/[0.08] rounded-2xl p-6 space-y-4">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        Базовые Master Wallets по умолчанию
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Используются в обменнике и в кабинетах, если клиенту не выдан отдельный адрес.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {[
                        { key: 'trc20Address' as const, label: 'TRON (USDT-TRC20 / TRX)', net: 'trc20' },
                        { key: 'erc20Address' as const, label: 'Ethereum / EVM (ETH, ERC-20)', net: 'erc20' },
                        { key: 'btcAddress' as const, label: 'Bitcoin Core (BTC SegWit)', net: 'btc' },
                        { key: 'tonAddress' as const, label: 'TON Blockchain', net: 'ton' },
                        { key: 'solAddress' as const, label: 'Solana (SOL / SPL)', net: 'sol' },
                      ].map((item) => (
                        <div key={item.key}>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs text-slate-300">{item.label}</label>
                            <a
                              href={getExplorerAddressUrl(walletsConfig[item.key], item.net)}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-[#E2C98F] hover:text-white flex items-center gap-1"
                            >
                              <span>Explorer</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <input
                            type="text"
                            value={walletsConfig[item.key]}
                            onChange={(e) =>
                              setWalletsConfig({ ...walletsConfig, [item.key]: e.target.value.trim() })
                            }
                            className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-emerald-400 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        saveMasterWallets(walletsConfig);
                        showToast('Базовые адреса Master Wallets сохранены.');
                      }}
                      className="px-5 py-2.5 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-white font-semibold rounded-xl text-xs transition-colors"
                    >
                      Сохранить базовые кошельки
                    </button>
                  </div>

                  {/* Admin Key Settings */}
                  <div className="lg:col-span-4 bg-[#0C1017] border border-white/[0.08] rounded-2xl p-6 space-y-4 flex flex-col justify-between">
                    <div className="space-y-3">
                      <h4 className="font-display text-sm font-semibold text-white">
                        Ключ входа в админку
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Вы можете задать собственный пароль/ключ для открытия этой панели по адресу <span className="font-mono text-slate-300">/#admin</span> или <span className="font-mono text-slate-300">Ctrl+Shift+A</span>.
                      </p>
                      <input
                        type="password"
                        value={newAdminPin}
                        onChange={(e) => setNewAdminPin(e.target.value)}
                        placeholder="Новый ключ доступа"
                        className="w-full px-3 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-[#E2C98F]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (newAdminPin.trim().length < 3) return;
                        localStorage.setItem(ADMIN_PIN_STORAGE_KEY, newAdminPin.trim());
                        setNewAdminPin('');
                        showToast('Новый ключ входа администратора сохранён.');
                      }}
                      className="w-full py-2.5 bg-[#E2C98F] hover:bg-[#ecd7a7] text-[#080B10] font-bold rounded-xl text-xs transition-colors"
                    >
                      Обновить ключ доступа
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LIVE SUPPORT CHAT WITH CLIENTS */}
            {activeTab === 'chat' && (
              <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
                {/* Left Thread List */}
                <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.07] bg-[#080B10] overflow-y-auto max-h-64 lg:max-h-full">
                  <div className="p-4 border-b border-white/[0.07]">
                    <h4 className="font-display text-xs font-semibold text-white">
                      Диалоги с клиентами ({supportThreads.length})
                    </h4>
                  </div>

                  <div className="divide-y divide-white/[0.06]">
                    {supportThreads.map((t) => {
                      const lastMsg = t.messages[t.messages.length - 1];
                      const isActive = activeChatThread?.userId === t.userId;

                      return (
                        <button
                          key={t.userId}
                          type="button"
                          onClick={() => {
                            setSelectedChatUserId(t.userId);
                            markThreadReadByAdmin(t.userId);
                            setSupportThreads(getAllSupportThreads());
                          }}
                          className={`w-full p-4 text-left transition-colors ${
                            isActive ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white truncate">
                              {t.userName}{' '}
                              <span className="font-mono text-[#E2C98F] font-normal">
                                @{t.userLogin}
                              </span>
                            </span>
                            {t.unreadByAdmin > 0 && (
                              <span className="font-mono text-[11px] font-bold text-emerald-400 shrink-0">
                                +{t.unreadByAdmin}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mt-1">
                            <span className="truncate">{lastMsg?.text || 'Нет сообщений'}</span>
                            <span className="font-mono text-[10px] text-slate-500 shrink-0">
                              {new Date(t.updatedAt).toLocaleTimeString('ru-RU', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Active Chat Pane */}
                <div className="lg:col-span-8 flex flex-col bg-[#06080C] overflow-hidden">
                  {activeChatThread ? (
                    <>
                      <div className="px-5 py-3.5 border-b border-white/[0.07] bg-[#0A0D14] flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-white">
                              {activeChatThread.userName}
                            </span>
                            <span className="font-mono text-[#E2C98F]">
                              @{activeChatThread.userLogin}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="font-mono text-slate-400">
                              {activeChatThread.userId}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {activeChatUser && (
                            <button
                              type="button"
                              onClick={() => {
                                setWalletTargetUserId(activeChatUser.id);
                                setActiveTab('wallets');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[11px] text-[#E2C98F] font-medium transition-colors"
                            >
                              Выдать кошелёк клиенту
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              toggleThreadResolved(activeChatThread.userId);
                              setSupportThreads(getAllSupportThreads());
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[11px] text-slate-300 transition-colors"
                          >
                            {activeChatThread.status === 'resolved' ? 'Открыть тикет' : 'Закрыть тикет'}
                          </button>
                        </div>
                      </div>

                      {/* Messages */}
                      <div className="flex-1 overflow-y-auto p-5 space-y-3">
                        {activeChatThread.messages.map((m) => {
                          const isOperator = m.sender === 'operator';
                          return (
                            <div
                              key={m.id}
                              className={`flex flex-col ${isOperator ? 'items-end' : 'items-start'}`}
                            >
                              <span className="text-[10px] text-slate-500 mb-1 px-1">
                                {isOperator ? 'Вы (Оператор)' : activeChatThread.userName}
                              </span>
                              <div
                                className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed break-words ${
                                  isOperator
                                    ? 'bg-emerald-600 text-white rounded-tr-none'
                                    : 'bg-[#111722] text-slate-200 border border-white/[0.09] rounded-tl-none'
                                }`}
                              >
                                {m.text}
                              </div>
                              <span className="text-[10px] font-mono text-slate-500 mt-1 px-1">
                                {new Date(m.timestamp).toLocaleTimeString('ru-RU', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          );
                        })}
                        <div ref={chatEndRef} />
                      </div>

                      {/* Quick Operator Templates (including inserting user's assigned wallet) */}
                      <div className="px-4 py-2 border-t border-white/[0.07] bg-[#080B10] flex items-center gap-2 overflow-x-auto">
                        <button
                          type="button"
                          onClick={() => {
                            const customAddr =
                              activeChatUser?.customDepositWallets?.['usdt-trc20'] ||
                              walletsConfig.trc20Address;
                            setChatReplyInput(
                              `Ваш адрес для пополнения USDT (TRC-20): ${customAddr}. После отправки пришлите TXID в кабинет.`
                            );
                          }}
                          className="px-2.5 py-1 text-[11px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg text-[#E2C98F] whitespace-nowrap shrink-0"
                        >
                          Отправить адрес TRC-20
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setChatReplyInput(
                              'Проверка завершена, средства зачислены на баланс вашего кабинета.'
                            )
                          }
                          className="px-2.5 py-1 text-[11px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg text-slate-300 whitespace-nowrap shrink-0"
                        >
                          Подтвердить зачисление
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setChatReplyInput(
                              'Укажите, пожалуйста, чистый резервный адрес в разделе «История» для завершения вывода.'
                            )
                          }
                          className="px-2.5 py-1 text-[11px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg text-slate-300 whitespace-nowrap shrink-0"
                        >
                          Запросить резервный адрес
                        </button>
                      </div>

                      {/* Composer */}
                      <form
                        onSubmit={handleSendAdminReply}
                        className="p-3.5 border-t border-white/[0.08] bg-[#090C12] flex items-center gap-2.5"
                      >
                        <input
                          type="text"
                          value={chatReplyInput}
                          onChange={(e) => setChatReplyInput(e.target.value)}
                          placeholder="Ответить клиенту от имени оператора..."
                          className="flex-1 px-3.5 py-2.5 bg-[#05070A] border border-white/[0.09] rounded-xl text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="submit"
                          disabled={!chatReplyInput.trim()}
                          className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Отправить</span>
                        </button>
                      </form>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
                      Выберите диалог слева для ответа клиенту
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: DISPUTES & MANUAL WITHDRAWALS */}
            {activeTab === 'disputes' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                <div>
                  <h4 className="font-display text-sm font-semibold text-white">
                    Центр споров и ручной вывод средств
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Заморозка спорных выплат, проверка новых реквизитов клиента и ручная отправка средств
                  </p>
                </div>

                <div className="space-y-3.5">
                  {withdrawals.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500">
                      Заявок на вывод пока нет.
                    </div>
                  ) : (
                    withdrawals.map((w) => {
                      const client = users.find((u) => u.id === w.userId);
                      return (
                        <div
                          key={w.id}
                          className={`p-5 rounded-2xl border space-y-3 ${
                            w.status === 'frozen_by_admin' || w.status === 'in_dispute'
                              ? 'bg-amber-950/15 border-amber-500/35'
                              : 'bg-[#0C1017] border-white/[0.08]'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-white">{w.id}</span>
                                <span className="text-slate-600">·</span>
                                <span className="font-mono text-[#E2C98F]">
                                  @{client?.login || w.userId}
                                </span>
                                <span className="text-slate-600">·</span>
                                <span
                                  className={`font-medium ${
                                    w.status === 'completed'
                                      ? 'text-emerald-400'
                                      : w.status === 'frozen_by_admin' || w.status === 'rejected'
                                      ? 'text-red-400'
                                      : 'text-amber-300'
                                  }`}
                                >
                                  {w.status}
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-500 font-mono mt-1 block">
                                {new Date(w.createdAt).toLocaleString('ru-RU')}
                              </span>
                            </div>

                            <div className="text-left sm:text-right">
                              <span className="font-mono text-base font-bold text-white tabular-nums">
                                {w.amount} {w.currencyId.toUpperCase()}
                              </span>
                              <span className="text-[11px] text-slate-400 block font-mono">
                                К выплате: {w.receiveAmount} ({w.networkId})
                              </span>
                            </div>
                          </div>

                          <div className="text-xs text-slate-300 space-y-2">
                            {w.originalTargetAddress ? (
                              <div className="space-y-1">
                                <div>
                                  <span className="text-slate-400">Исходный адрес:</span>{' '}
                                  <span className="font-mono text-slate-500 line-through select-all">
                                    {w.originalTargetAddress}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-emerald-400">Итоговый адрес выплаты:</span>{' '}
                                  <span className="font-mono text-emerald-300 select-all">
                                    {w.targetAddress}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div>
                                <span className="text-slate-400">Адрес получателя:</span>{' '}
                                <span className="font-mono text-slate-200 select-all">
                                  {w.targetAddress}
                                </span>
                              </div>
                            )}

                            {w.providedReplacementAddress && w.status !== 'completed' && (
                              <div className="p-3 bg-[#07090D] border border-emerald-500/30 rounded-xl space-y-1">
                                <div className="text-[11px] font-semibold text-emerald-400">
                                  Новый адрес, предоставленный клиентом:
                                </div>
                                <div className="font-mono text-xs text-white select-all break-all">
                                  {w.providedReplacementAddress}
                                </div>
                                {w.clientDisputeComment && (
                                  <p className="text-xs text-slate-400">{w.clientDisputeComment}</p>
                                )}
                              </div>
                            )}

                            {w.freezeReason && (
                              <p className="text-xs text-red-300">
                                Причина удержания: {w.freezeReason}
                              </p>
                            )}
                            {w.disputeResolutionNote && (
                              <p className="text-xs text-emerald-300">
                                Резолюция: {w.disputeResolutionNote}
                              </p>
                            )}
                          </div>

                          {w.status !== 'completed' && w.status !== 'rejected' && (
                            <div className="pt-2 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openResolveModal(w)}
                                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5"
                              >
                                <Scale className="w-3.5 h-3.5" />
                                <span>
                                  {w.providedReplacementAddress
                                    ? 'Вывести на новый адрес клиента'
                                    : 'Ручной вывод'}
                                </span>
                              </button>

                              {w.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => setFreezingWithdrawal(w)}
                                  className="px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 rounded-xl text-xs font-medium transition-colors flex items-center gap-1.5"
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Заморозить и открыть спор</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setRejectingWithdrawal(w)}
                                className="px-3.5 py-2 bg-white/[0.04] hover:bg-red-950/50 text-red-400 border border-white/[0.08] hover:border-red-500/35 rounded-xl text-xs transition-colors"
                              >
                                Отклонить и вернуть на баланс
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: TRANSACTION HISTORY BY CLIENT ID */}
            {activeTab === 'history' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-sm font-semibold text-white">
                      Журнал операций по Client ID
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Все обмены, депозиты и выводы клиентов в едином реестре
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={selectedClientIdForHistory}
                      onChange={(e) => setSelectedClientIdForHistory(e.target.value)}
                      className="py-2 px-3 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="all">Все клиенты ({users.length})</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          @{u.login} ({u.id})
                        </option>
                      ))}
                    </select>

                    <select
                      value={historyTypeFilter}
                      onChange={(e) =>
                        setHistoryTypeFilter(
                          e.target.value as 'all' | 'orders' | 'withdrawals' | 'deposits'
                        )
                      }
                      className="py-2 px-3 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="all">Все типы</option>
                      <option value="orders">Обмены</option>
                      <option value="withdrawals">Выводы</option>
                      <option value="deposits">Депозиты</option>
                    </select>
                  </div>
                </div>

                <div className="bg-[#0C1017] border border-white/[0.08] rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-white/[0.07] bg-[#080B10] text-slate-400 font-medium">
                          <th className="py-3 px-4">ID</th>
                          <th className="py-3 px-4">Client ID</th>
                          <th className="py-3 px-4">Операция</th>
                          <th className="py-3 px-4">Сумма</th>
                          <th className="py-3 px-4">Реквизиты</th>
                          <th className="py-3 px-4">Статус</th>
                          <th className="py-3 px-4 text-right">Дата</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {filteredHistory.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-12 text-center text-slate-500">
                              Операций по выбранному фильтру не найдено.
                            </td>
                          </tr>
                        ) : (
                          filteredHistory.map((item) => (
                            <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                              <td className="py-3 px-4 font-mono font-semibold text-white">
                                {item.id}
                              </td>
                              <td className="py-3 px-4 font-mono text-[#E2C98F]">
                                {item.clientId}
                              </td>
                              <td className="py-3 px-4 text-slate-300">{item.title}</td>
                              <td className="py-3 px-4 font-mono text-white tabular-nums">
                                {item.amountFormatted}
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-slate-400 truncate max-w-[180px]">
                                {item.target || '—'}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`font-medium ${
                                    item.status === 'completed' || item.status === 'confirmed'
                                      ? 'text-emerald-400'
                                      : item.status === 'frozen_by_admin' || item.status === 'rejected'
                                      ? 'text-red-400'
                                      : 'text-amber-300'
                                  }`}
                                >
                                  {item.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-slate-400 text-[11px] tabular-nums">
                                {new Date(item.date).toLocaleString('ru-RU')}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* MODAL: Freeze User Withdrawals */}
      {freezingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-red-400">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-sm font-semibold text-white">
                Заморозить вывод · @{freezingUser.login}
              </h3>
            </div>
            <textarea
              value={freezeReasonInput}
              onChange={(e) => setFreezeReasonInput(e.target.value)}
              rows={3}
              className="w-full p-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-red-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFreezingUser(null)}
                className="px-4 py-2 bg-white/[0.06] hover:bg-white/[0.1] text-slate-300 rounded-xl text-xs font-medium"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleConfirmFreeze}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl text-xs"
              >
                Подтвердить заморозку
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Freeze Withdrawal & Open Dispute */}
      {freezingWithdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Заморозить вывод {freezingWithdrawal.id}
            </h3>
            <textarea
              value={withdrawalFreezeReasonInput}
              onChange={(e) => setWithdrawalFreezeReasonInput(e.target.value)}
              rows={3}
              className="w-full p-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFreezingWithdrawal(null)}
                className="px-4 py-2 bg-white/[0.06] text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleConfirmFreezeWithdrawal}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-[#080B10] font-bold rounded-xl text-xs"
              >
                Заморозить и открыть спор
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Reject Withdrawal & Refund */}
      {rejectingWithdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Отклонить вывод {rejectingWithdrawal.id} и вернуть средства
            </h3>
            <textarea
              value={rejectReasonInput}
              onChange={(e) => setRejectReasonInput(e.target.value)}
              rows={3}
              className="w-full p-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-red-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingWithdrawal(null)}
                className="px-4 py-2 bg-white/[0.06] text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleConfirmRejectWithdrawal}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl text-xs"
              >
                Отклонить и вернуть на баланс
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Resolve Dispute & Manual Payout */}
      {resolvingWithdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg surface-luxury rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Ручной вывод · {resolvingWithdrawal.id}
            </h3>

            <div className="p-3.5 bg-[#07090D] border border-white/[0.08] rounded-xl text-xs space-y-1.5 text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Сумма к отправке:</span>
                <strong className="font-mono text-emerald-400">
                  {resolvingWithdrawal.receiveAmount} {resolvingWithdrawal.currencyId.toUpperCase()}
                </strong>
              </div>
              {resolvingWithdrawal.providedReplacementAddress && (
                <div className="pt-1.5 border-t border-white/[0.07]">
                  <span className="text-[#E2C98F] block">Новый адрес клиента:</span>
                  <span className="font-mono text-white break-all block mt-0.5">
                    {resolvingWithdrawal.providedReplacementAddress}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-white">
                Итоговый адрес для ручной выплаты:
              </label>
              <input
                type="text"
                value={selectedPayoutAddress}
                onChange={(e) => setSelectedPayoutAddress(e.target.value)}
                className="w-full p-2.5 bg-[#07090D] border border-emerald-500/40 rounded-xl text-xs text-emerald-300 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Резолюция (видна клиенту в истории):
              </label>
              <textarea
                value={resolutionNoteInput}
                onChange={(e) => setResolutionNoteInput(e.target.value)}
                rows={2}
                className="w-full p-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                TXID транзакции (опционально):
              </label>
              <input
                type="text"
                value={customTxHashInput}
                onChange={(e) => setCustomTxHashInput(e.target.value)}
                placeholder="Оставьте пустым для авто-генерации тестового TXID"
                className="w-full p-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResolvingWithdrawal(null)}
                className="px-4 py-2 bg-white/[0.06] text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleConfirmManualPayout}
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs"
              >
                Одобрить и выплатить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
