import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  User,
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  ShieldAlert,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Plus,
  RefreshCw,
  LogOut,
  Users,
  ExternalLink,
  Info,
  MessageSquare,
} from 'lucide-react';
import { UserProfile, DepositTransaction, WithdrawalTransaction } from '../types/user';
import { Currency } from '../types/crypto';
import { CurrencyIcon } from './CurrencyIcon';
import {
  getUserDeposits,
  getUserWithdrawals,
  createDeposit,
  confirmDeposit,
  createWithdrawal,
  getAllUsers,
  setCurrentUser,
  logoutUser,
  resolveDepositAddressForUser,
  submitDisputeReplacementAddress,
  USERS_UPDATED_EVENT,
} from '../services/userService';
import { sendSupportMessage } from '../services/supportService';
import { validateRecipientAddress } from '../utils/validators';
import {
  getExplorerTxUrl,
  getExplorerAddressUrl,
  verifyRealBlockchainTx,
  sendWeb3Transaction,
  OnchainTxVerification,
} from '../services/blockchainService';

interface UserCabinetProps {
  user: UserProfile;
  currencies: Currency[];
  onUserUpdated: (updated: UserProfile | null) => void;
  onOpenSupport: () => void;
  onClose?: () => void;
}

export const UserCabinet: React.FC<UserCabinetProps> = ({
  user,
  currencies,
  onUserUpdated,
  onOpenSupport,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'deposit' | 'withdraw' | 'history'>('overview');
  const [deposits, setDeposits] = useState<DepositTransaction[]>(() => getUserDeposits(user.id));
  const [withdrawals, setWithdrawals] = useState<WithdrawalTransaction[]>(() => getUserWithdrawals(user.id));

  // Deposit state
  const [depCurrencyId, setDepCurrencyId] = useState('usdt');
  const [depNetworkId, setDepNetworkId] = useState('usdt-trc20');
  const [depAmount, setDepAmount] = useState('500');
  const [activeDeposit, setActiveDeposit] = useState<DepositTransaction | null>(null);
  const [depQrUrl, setDepQrUrl] = useState('');

  // Real on-chain verification state
  const [inputTxHash, setInputTxHash] = useState('');
  const [isVerifyingTx, setIsVerifyingTx] = useState(false);
  const [txVerificationResult, setTxVerificationResult] = useState<OnchainTxVerification | null>(null);
  const [isWeb3Sending, setIsWeb3Sending] = useState(false);
  const [web3Error, setWeb3Error] = useState<string | null>(null);

  // Withdrawal state
  const [wthCurrencyId, setWthCurrencyId] = useState('usdt');
  const [wthNetworkId, setWthNetworkId] = useState('usdt-trc20');
  const [wthAmount, setWthAmount] = useState('');
  const [wthTargetAddress, setWthTargetAddress] = useState('');
  const [wthMemo, setWthMemo] = useState('');
  const [wthError, setWthError] = useState<string | null>(null);
  const [wthSuccess, setWthSuccess] = useState<string | null>(null);

  // Dispute Address Submission State
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [disputeTargetWithdrawal, setDisputeTargetWithdrawal] = useState<WithdrawalTransaction | null>(null);
  const [replacementAddr, setReplacementAddr] = useState('');
  const [replacementMemo, setReplacementMemo] = useState('');
  const [replacementComment, setReplacementComment] = useState('');
  const [disputeSuccessMsg, setDisputeSuccessMsg] = useState<string | null>(null);
  const [disputeErrorMsg, setDisputeErrorMsg] = useState<string | null>(null);

  // Switch client modal
  const [isSwitchingUser, setIsSwitchingUser] = useState(false);
  const [copiedItem, setCopiedItem] = useState<string | null>(null);

  const selectedDepCurrency = currencies.find((c) => c.id === depCurrencyId) || currencies[0];
  const selectedDepNetwork =
    selectedDepCurrency.networks.find((n) => n.id === depNetworkId) || selectedDepCurrency.networks[0];

  const resolvedDepositInfo = resolveDepositAddressForUser(user, selectedDepNetwork.id);

  const selectedWthCurrency = currencies.find((c) => c.id === wthCurrencyId) || currencies[0];
  const selectedWthNetwork =
    selectedWthCurrency.networks.find((n) => n.id === wthNetworkId) || selectedWthCurrency.networks[0];

  const refreshHistory = () => {
    setDeposits(getUserDeposits(user.id));
    setWithdrawals(getUserWithdrawals(user.id));
  };

  useEffect(() => {
    setDeposits(getUserDeposits(user.id));
    setWithdrawals(getUserWithdrawals(user.id));
  }, [user]);

  // Real-time sync when admin assigns wallets, freezes account, or updates balances across tabs
  useEffect(() => {
    const syncLatest = () => {
      const fresh = getAllUsers().find((u) => u.id === user.id);
      if (fresh) {
        onUserUpdated(fresh);
      }
      setDeposits(getUserDeposits(user.id));
      setWithdrawals(getUserWithdrawals(user.id));
    };

    window.addEventListener(USERS_UPDATED_EVENT, syncLatest);
    window.addEventListener('storage', syncLatest);
    return () => {
      window.removeEventListener(USERS_UPDATED_EVENT, syncLatest);
      window.removeEventListener('storage', syncLatest);
    };
  }, [user.id, onUserUpdated]);

  // Generate QR for deposit address
  useEffect(() => {
    if (activeDeposit?.depositAddress) {
      QRCode.toDataURL(activeDeposit.depositAddress, {
        width: 200,
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' },
      }).then(setDepQrUrl);
    }
  }, [activeDeposit]);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedItem(label);
    setTimeout(() => setCopiedItem(null), 2000);
  };

  // Calculate total portfolio value in USD
  const totalBalanceUsd = Object.entries(user.balances).reduce((acc, [currId, amount]) => {
    const curr = currencies.find((c) => c.id === currId);
    if (!curr) return acc;
    return acc + amount * curr.usdPrice;
  }, 0);

  const rubCurrency = currencies.find((c) => c.id === 'rub');
  const usdToRub = rubCurrency ? 1 / rubCurrency.usdPrice : 98.5;
  const totalBalanceRub = totalBalanceUsd * usdToRub;

  // Handle Create Deposit Request (using admin-assigned personal address or master address)
  const handleStartDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(depAmount) || 0;
    if (num <= 0) return;

    const resolved = resolveDepositAddressForUser(user, selectedDepNetwork.id);
    const dep = createDeposit(
      user.id,
      selectedDepCurrency.id,
      selectedDepNetwork.id,
      num,
      resolved.address,
      resolved.memo
    );
    setActiveDeposit(dep);
    setInputTxHash('');
    setTxVerificationResult(null);
    setWeb3Error(null);
    refreshHistory();
  };

  // Request personal deposit wallet directly from operator in Live Support Chat
  const handleRequestPersonalWallet = () => {
    sendSupportMessage({
      userId: user.id,
      userLogin: user.login,
      userName: user.name,
      sender: 'user',
      text: `Здравствуйте! Прошу выдать персональный адрес кошелька для пополнения: ${selectedDepCurrency.symbol} (${selectedDepNetwork.name}) для кабинета ${user.id}.`,
    });
    onOpenSupport();
  };

  // Verify Real On-chain Transaction Hash from client's wallet
  const handleVerifyRealTx = async () => {
    if (!activeDeposit || !inputTxHash.trim()) return;
    setIsVerifyingTx(true);
    setTxVerificationResult(null);

    try {
      const res = await verifyRealBlockchainTx({
        txHash: inputTxHash.trim(),
        networkId: activeDeposit.networkId,
        expectedRecipient: activeDeposit.depositAddress,
        expectedAmount: activeDeposit.amount,
      });

      setTxVerificationResult(res);

      if (res.isValid && res.isConfirmed) {
        const confirmed = confirmDeposit(activeDeposit.id);
        if (confirmed) {
          confirmed.txHash = res.txHash;
          setActiveDeposit(confirmed);
          const all = getAllUsers();
          const updated = all.find((u) => u.id === user.id);
          if (updated) onUserUpdated(updated);
          refreshHistory();
        }
      }
    } finally {
      setIsVerifyingTx(false);
    }
  };

  // Direct Web3 MetaMask payment
  const handleWeb3Pay = async () => {
    if (!activeDeposit) return;
    setWeb3Error(null);
    setIsWeb3Sending(true);
    const res = await sendWeb3Transaction({
      toAddress: activeDeposit.depositAddress,
      amountEth: (activeDeposit.amount * selectedDepCurrency.usdPrice) / 3120,
    });
    setIsWeb3Sending(false);

    if (res.success && res.txHash) {
      setInputTxHash(res.txHash);
      const confirmed = confirmDeposit(activeDeposit.id);
      if (confirmed) {
        confirmed.txHash = res.txHash;
        setActiveDeposit(confirmed);
        const all = getAllUsers();
        const updated = all.find((u) => u.id === user.id);
        if (updated) onUserUpdated(updated);
        refreshHistory();
      }
    } else if (res.error) {
      setWeb3Error(res.error);
    }
  };

  // Simulate Deposit Credit (instant test balance update)
  const handleSimulateDepositCredit = () => {
    if (!activeDeposit) return;
    const confirmed = confirmDeposit(activeDeposit.id);
    if (confirmed) {
      setActiveDeposit(confirmed);
      const all = getAllUsers();
      const updated = all.find((u) => u.id === user.id);
      if (updated) {
        onUserUpdated(updated);
      }
      refreshHistory();
    }
  };

  // Handle Withdrawal Request
  const handleWithdrawalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setWthError(null);
    setWthSuccess(null);

    const amountNum = parseFloat(wthAmount) || 0;
    if (amountNum <= 0) {
      setWthError('Введите корректную сумму вывода');
      return;
    }

    // Validate target address
    const val = validateRecipientAddress(wthTargetAddress, selectedWthNetwork, wthMemo);
    if (!val.isValid) {
      setWthError(val.error || 'Проверьте адрес получения');
      return;
    }

    const res = createWithdrawal({
      userId: user.id,
      currencyId: selectedWthCurrency.id,
      networkId: selectedWthNetwork.id,
      amount: amountNum,
      fee: selectedWthNetwork.withdrawalFee,
      targetAddress: wthTargetAddress.trim(),
      memo: wthMemo.trim() || undefined,
    });

    if (!res.success) {
      setWthError(res.error || 'Ошибка при создании заявки на вывод');
    } else {
      setWthSuccess(`Заявка на вывод ${res.withdrawal?.id} успешно создана и передана на обработку`);
      setWthAmount('');
      setWthTargetAddress('');
      setWthMemo('');
      // Reload updated user balances
      const all = getAllUsers();
      const updated = all.find((u) => u.id === user.id);
      if (updated) onUserUpdated(updated);
      refreshHistory();
    }
  };

  // Submit new address for disputed withdrawal
  const handleSubmitDisputeAddress = (e: React.FormEvent) => {
    e.preventDefault();
    setDisputeErrorMsg(null);
    if (!disputeTargetWithdrawal || !replacementAddr.trim()) return;

    const res = submitDisputeReplacementAddress({
      withdrawalId: disputeTargetWithdrawal.id,
      newAddress: replacementAddr.trim(),
      memo: replacementMemo.trim() || undefined,
      clientComment: replacementComment.trim() || undefined,
    });

    if (res.success) {
      setDisputeSuccessMsg(`Новый адрес (${replacementAddr.trim()}) передан администратору для проведения ручной выплаты.`);
      const all = getAllUsers();
      const updated = all.find((u) => u.id === user.id);
      if (updated) onUserUpdated(updated);
      refreshHistory();
      setTimeout(() => {
        setIsDisputeModalOpen(false);
        setDisputeSuccessMsg(null);
      }, 2500);
    } else {
      setDisputeErrorMsg(res.error || 'Ошибка отправки нового адреса');
    }
  };

  // Open dispute replacement address dialog for a specific withdrawal
  const handleOpenDisputeForm = (w: WithdrawalTransaction) => {
    setDisputeTargetWithdrawal(w);
    setReplacementAddr(w.providedReplacementAddress || '');
    setReplacementMemo(w.providedReplacementMemo || '');
    setReplacementComment(w.clientDisputeComment || '');
    setIsDisputeModalOpen(true);
  };

  // Switch demo client
  const handleSwitchUser = (targetUser: UserProfile) => {
    setCurrentUser(targetUser);
    onUserUpdated(targetUser);
    setIsSwitchingUser(false);
    refreshHistory();
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      {/* User Header Profile Card */}
      <div className="surface-luxury rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-white/[0.07]">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-[#E2C98F] flex items-center justify-center font-display font-semibold text-xl text-[#04120C] shadow-lg shadow-emerald-500/15">
              {(user.login || user.name).slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-white tracking-tight">
                  {user.name}
                </h2>
                <span className="text-xs font-mono text-[#E2C98F]">
                  @{user.login}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-400 mt-1">
                <span className="font-mono text-slate-300 font-semibold">{user.id}</span>
                <span aria-hidden="true">·</span>
                <span>{user.verificationLevel === 'verified' ? 'Верифицирован' : 'Стандартный аккаунт'}</span>
                {user.telegramUsername && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400">{user.telegramUsername}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsSwitchingUser(true)}
              className="px-3 py-1.5 bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white rounded-lg text-xs font-medium transition-colors border border-white/[0.08] flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Сменить профиль</span>
            </button>
            <button
              type="button"
              onClick={() => {
                logoutUser();
                onUserUpdated(null);
              }}
              className="px-3 py-1.5 bg-white/[0.04] hover:bg-red-950/50 text-slate-300 hover:text-red-300 rounded-lg text-xs font-medium transition-colors border border-white/[0.08] hover:border-red-500/30 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Выйти</span>
            </button>
          </div>
        </div>

        {/* Total portfolio strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6">
          <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl">
            <span className="text-xs text-slate-400 block">Общий баланс портфеля:</span>
            <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
              ${totalBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <span className="font-mono text-xs text-emerald-400 block mt-0.5 tabular-nums">
              ≈ {totalBalanceRub.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽
            </span>
          </div>

          <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl">
            <span className="text-xs text-slate-400 block">Статус вывода средств:</span>
            <div className="flex items-center gap-2 mt-1">
              {user.withdrawalsFrozen ? (
                <div className="flex items-center gap-1.5 text-red-400 font-semibold text-sm">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Вывод заморожен администратором</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-emerald-400 font-semibold text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Вывод активен (без ограничений)</span>
                </div>
              )}
            </div>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              {user.withdrawalsFrozen ? 'Ограничение наложено СБ' : 'Лимит до $100,000 / сут'}
            </span>
          </div>

          <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl">
            <span className="text-xs text-slate-400 block">Текущий спор / обращение:</span>
            <div className="mt-1">
              {user.disputeOpen ? (
                <span className="text-xs font-semibold text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Открыт диспут с клиентом</span>
                </span>
              ) : (
                <span className="text-xs font-medium text-slate-300">Споров нет</span>
              )}
            </div>
            <button
              onClick={onOpenSupport}
              className="text-[11px] text-emerald-400 hover:text-emerald-300 mt-1 block font-medium"
            >
              Связаться с финансовым отделом →
            </button>
          </div>
        </div>
      </div>

      {/* Freeze / Dispute Banner (if frozen by admin) */}
      {(user.withdrawalsFrozen || user.disputeOpen) && (
        <div className="p-5 bg-red-950/40 border border-red-800/60 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-red-200">
                {user.disputeOpen ? 'Открыт спор по транзакции вывода средств' : `Вывод средств для вашего аккаунта (${user.id}) заморожен`}
              </h4>
              <p className="text-xs text-red-300/80">
                <strong>Причина:</strong> {user.freezeReason || user.disputeReason || 'Проверка источников средств службой безопасности.'}
              </p>
              {withdrawals.find((w) => w.status === 'in_dispute' || w.status === 'frozen_by_admin')?.providedReplacementAddress && (
                <p className="text-xs text-cyan-300 bg-cyan-950/40 p-2 rounded-lg border border-cyan-800/50">
                  ✓ Вы уже передали новый адрес реквизитов:{' '}
                  <span className="font-mono font-bold">
                    {withdrawals.find((w) => w.status === 'in_dispute' || w.status === 'frozen_by_admin')?.providedReplacementAddress}
                  </span>{' '}
                  (Ожидает ручной проверки и выплаты администратором).
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {withdrawals.some((w) => w.status === 'in_dispute' || w.status === 'frozen_by_admin') && (
              <button
                type="button"
                onClick={() => {
                  const target = withdrawals.find((w) => w.status === 'in_dispute' || w.status === 'frozen_by_admin');
                  if (target) handleOpenDisputeForm(target);
                }}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold text-xs rounded-xl transition-all shadow-md flex items-center gap-1.5"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>
                  {withdrawals.find((w) => w.status === 'in_dispute' || w.status === 'frozen_by_admin')?.providedReplacementAddress
                    ? 'Изменить адрес выплаты'
                    : 'Предоставить новый адрес для выплаты'}
                </span>
              </button>
            )}

            <button
              onClick={onOpenSupport}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs rounded-xl transition-colors border border-slate-700"
            >
              Поддержка
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
            activeTab === 'overview'
              ? 'bg-slate-800 text-emerald-400 border border-slate-700/60 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Мои кошельки и балансы</span>
        </button>

        <button
          onClick={() => setActiveTab('deposit')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
            activeTab === 'deposit'
              ? 'bg-slate-800 text-emerald-400 border border-slate-700/60 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ArrowDownToLine className="w-4 h-4" />
          <span>Пополнить (Депозит)</span>
        </button>

        <button
          onClick={() => setActiveTab('withdraw')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
            activeTab === 'withdraw'
              ? 'bg-slate-800 text-emerald-400 border border-slate-700/60 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ArrowUpFromLine className="w-4 h-4" />
          <span>Вывести средства</span>
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
            activeTab === 'history'
              ? 'bg-slate-800 text-emerald-400 border border-slate-700/60 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>История операций ({deposits.length + withdrawals.length})</span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW & BALANCES */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {currencies.map((curr) => {
              const bal = user.balances[curr.id] || 0;
              const valUsd = bal * curr.usdPrice;

              return (
                <div
                  key={curr.id}
                  className="bg-[#0D1118] border border-slate-800 hover:border-slate-700 rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <CurrencyIcon currency={curr} size="lg" />
                      <div>
                        <h4 className="font-semibold text-white text-sm">{curr.symbol}</h4>
                        <span className="text-xs text-slate-400">{curr.name}</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <span className="text-xs text-slate-400">Доступный остаток:</span>
                    <div className="font-mono text-xl font-bold text-white tabular-nums mt-0.5">
                      {bal >= 1000
                        ? bal.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
                        : bal.toFixed(bal === 0 ? 2 : 4)}{' '}
                      <span className="text-xs font-normal text-slate-400">{curr.symbol}</span>
                    </div>
                    <div className="font-mono text-xs text-emerald-400 tabular-nums mt-0.5">
                      ≈ ${valUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                    <button
                      onClick={() => {
                        setDepCurrencyId(curr.id);
                        setDepNetworkId(curr.networks[0].id);
                        setActiveTab('deposit');
                      }}
                      className="flex-1 py-1.5 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 rounded-lg text-xs font-medium transition-colors border border-emerald-500/20 text-center"
                    >
                      Пополнить
                    </button>
                    <button
                      onClick={() => {
                        setWthCurrencyId(curr.id);
                        setWthNetworkId(curr.networks[0].id);
                        setActiveTab('withdraw');
                      }}
                      className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors border border-slate-700 text-center"
                    >
                      Вывести
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: DEPOSIT (ПОПОЛНЕНИЕ) */}
      {activeTab === 'deposit' && (
        <div className="surface-luxury rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-white tracking-tight">
                Пополнение баланса кабинета
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Выберите актив и сеть. Оператор может закрепить за вашим кабинетом индивидуальный адрес кошелька.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRequestPersonalWallet}
              className="px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.1] text-xs font-medium text-[#E2C98F] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Запросить кошелёк у оператора</span>
            </button>
          </div>

          {/* Live Assigned Address Preview for Selected Network */}
          <div className="p-4 rounded-xl bg-[#07090D] border border-white/[0.08] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-400">
                Текущий адрес для <strong className="text-white">{selectedDepNetwork.name}</strong>:
              </span>
              <span className={resolvedDepositInfo.isPersonal ? 'text-emerald-400 font-medium' : 'text-[#E2C98F] font-medium'}>
                {resolvedDepositInfo.isPersonal
                  ? 'Персональный адрес (выдан администратором)'
                  : 'Дежурный шлюз сервиса'}
              </span>
            </div>

            <div className="flex items-center gap-2 p-2.5 bg-[#0C1017] border border-white/[0.07] rounded-lg">
              <span className="font-mono text-xs text-emerald-400 break-all select-all flex-1">
                {resolvedDepositInfo.address}
              </span>
              <button
                type="button"
                onClick={() => copyToClipboard(resolvedDepositInfo.address, 'preview_addr')}
                className="p-1.5 bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 rounded-md transition-colors shrink-0"
                title="Скопировать адрес"
              >
                {copiedItem === 'preview_addr' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            {resolvedDepositInfo.memo && (
              <div className="text-[11px] text-slate-400">
                Memo / Назначение: <span className="font-mono text-[#E2C98F]">{resolvedDepositInfo.memo}</span>
              </div>
            )}
          </div>

          <form onSubmit={handleStartDeposit} className="space-y-4 max-w-xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Валюта:</label>
                <select
                  value={depCurrencyId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setDepCurrencyId(id);
                    const curr = currencies.find((c) => c.id === id);
                    if (curr) setDepNetworkId(curr.networks[0].id);
                  }}
                  className="w-full py-2.5 px-3 bg-[#07090D] border border-white/[0.09] rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  {currencies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.symbol} - {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Сеть депозита:</label>
                <select
                  value={depNetworkId}
                  onChange={(e) => setDepNetworkId(e.target.value)}
                  className="w-full py-2.5 px-3 bg-[#07090D] border border-white/[0.09] rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  {selectedDepCurrency.networks.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Ориентировочная сумма пополнения ({selectedDepCurrency.symbol}):
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={depAmount}
                onChange={(e) => setDepAmount(e.target.value)}
                placeholder="500"
                className="w-full py-2.5 px-3.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                required
              />
            </div>

            <button
              type="submit"
              className="py-3 px-6 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-2"
            >
              <ArrowDownToLine className="w-4 h-4" />
              <span>Создать заявку на пополнение и QR-код</span>
            </button>
          </form>

          {/* Active Deposit Box */}
          {activeDeposit && (
            <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <span className="text-xs text-slate-400">Заявка на депозит:</span>
                  <span className="font-mono text-sm font-bold text-white ml-2">
                    {activeDeposit.id}
                  </span>
                </div>
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                    activeDeposit.status === 'confirmed'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {activeDeposit.status === 'confirmed' ? 'Зачислено' : 'Ожидание депозита'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-6">
                {depQrUrl && (
                  <div className="p-2 bg-white rounded-xl shadow-lg shrink-0">
                    <img
                      src={depQrUrl}
                      alt="QR-код адреса"
                      className="w-32 h-32"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}

                <div className="space-y-4 flex-1 w-full">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs text-slate-400">
                        Официальный адрес депозита ({selectedDepNetwork.name}):
                      </label>
                      <a
                        href={getExplorerAddressUrl(activeDeposit.depositAddress, activeDeposit.networkId)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                      >
                        <span>Проверить адрес в эксплорере</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-xl">
                      <span className="font-mono text-xs text-emerald-400 break-all select-all flex-1">
                        {activeDeposit.depositAddress}
                      </span>
                      <button
                        onClick={() => copyToClipboard(activeDeposit.depositAddress, 'dep_addr')}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors shrink-0"
                        title="Скопировать адрес"
                      >
                        {copiedItem === 'dep_addr' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {activeDeposit.depositMemo && (
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">
                        Ваш индивидуальный ID депозита (Memo / Tag):
                      </label>
                      <div className="flex items-center gap-2 p-2 bg-slate-950 border border-slate-800 rounded-xl">
                        <span className="font-mono text-xs font-bold text-amber-400 flex-1">
                          {activeDeposit.depositMemo}
                        </span>
                        <button
                          onClick={() => copyToClipboard(activeDeposit.depositMemo!, 'dep_memo')}
                          className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors shrink-0"
                        >
                          {copiedItem === 'dep_memo' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-300 pt-1">
                    <span>Сумма к отправке:</span>
                    <span className="font-mono font-bold text-white text-sm">
                      {activeDeposit.amount} {selectedDepCurrency.symbol}
                    </span>
                  </div>

                  {/* Web3 Direct Deposit Button if EVM network */}
                  {(activeDeposit.networkId.includes('erc') || activeDeposit.networkId.includes('eth') || activeDeposit.networkId.includes('bep')) && activeDeposit.status === 'pending' && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={handleWeb3Pay}
                        disabled={isWeb3Sending}
                        className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20"
                      >
                        <Wallet className="w-4 h-4" />
                        <span>{isWeb3Sending ? 'Подключение кошелька...' : 'Оплатить напрямую через Web3 (MetaMask)'}</span>
                      </button>
                      {web3Error && (
                        <p className="text-xs text-red-400">{web3Error}</p>
                      )}
                    </div>
                  )}

                  {/* Real Blockchain TXID Verification Form */}
                  {activeDeposit.status === 'pending' && (
                    <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
                      <div className="flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-xs font-bold text-white block">
                            Подтверждение реального перевода по TXID:
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Отправили средства с кошелька TrustWallet, Bybit или Telegram? Вставьте хэш транзакции (TXID) для проверки в блокчейне:
                          </span>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={inputTxHash}
                          onChange={(e) => setInputTxHash(e.target.value)}
                          placeholder="Вставьте хэш транзакции (TXID / Hash)..."
                          className="flex-1 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyRealTx}
                          disabled={!inputTxHash.trim() || isVerifyingTx}
                          className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold rounded-lg text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isVerifyingTx ? 'animate-spin' : ''}`} />
                          <span>{isVerifyingTx ? 'Проверка...' : 'Проверить в сети'}</span>
                        </button>
                      </div>

                      {/* Verification feedback */}
                      {txVerificationResult && (
                        <div
                          className={`p-3 rounded-lg text-xs space-y-1.5 ${
                            txVerificationResult.isValid && txVerificationResult.isConfirmed
                              ? 'bg-emerald-950/40 border border-emerald-800/60 text-emerald-300'
                              : 'bg-red-950/40 border border-red-800/60 text-red-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold">
                              {txVerificationResult.isValid && txVerificationResult.isConfirmed
                                ? '✓ Реальная транзакция подтверждена!'
                                : 'Ошибка проверки транзакции'}
                            </span>
                            <a
                              href={txVerificationResult.explorerUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] underline flex items-center gap-1 opacity-90"
                            >
                              <span>Открыть в блокчейн-эксплорере</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <p className="text-[11px] opacity-90">
                            {txVerificationResult.rawDetails || txVerificationResult.error}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Instant Test Deposit Button for testing without real crypto */}
                  {activeDeposit.status === 'pending' && (
                    <div className="pt-1">
                      <button
                        onClick={handleSimulateDepositCredit}
                        className="w-full py-2 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-medium transition-colors flex items-center justify-center gap-2 border border-slate-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Тестовое зачисление в 1 клик (Для быстрой проверки)</span>
                      </button>
                    </div>
                  )}

                  {/* Confirmed Notice */}
                  {activeDeposit.status === 'confirmed' && (
                    <div className="p-4 bg-emerald-950/40 border border-emerald-800/60 rounded-xl text-xs text-emerald-300 space-y-1">
                      <div className="flex items-center gap-2 font-bold text-emerald-200">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>Депозит успешно подтвержден и зачислен!</span>
                      </div>
                      <p className="text-[11px] opacity-90">
                        Средства {activeDeposit.amount} {selectedDepCurrency.symbol} зачислены на баланс вашего кабинета.
                      </p>
                      {activeDeposit.txHash && (
                        <div className="pt-1 flex items-center gap-2">
                          <span className="text-[10px] text-slate-400 font-mono">TXID:</span>
                          <a
                            href={getExplorerTxUrl(activeDeposit.txHash, activeDeposit.networkId)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-[10px] text-cyan-400 underline truncate max-w-xs flex items-center gap-1"
                          >
                            <span>{activeDeposit.txHash}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: WITHDRAW (ВЫВОД СРЕДСТВ) */}
      {activeTab === 'withdraw' && (
        <div className="bg-[#0D1118] border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight">Вывод средств с баланса</h3>
            <p className="text-xs text-slate-400">
              Выводите средства на внешние кошельки или банковские карты РФ. Заявки обрабатываются автоматически или проходят проверку согласно регламенту.
            </p>
          </div>

          {wthError && (
            <div className="p-4 bg-red-950/40 border border-red-800/60 rounded-xl text-xs text-red-300 flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-red-200">Отклонено системой безопасности:</strong>
                <span>{wthError}</span>
              </div>
            </div>
          )}

          {wthSuccess && (
            <div className="p-4 bg-emerald-950/40 border border-emerald-800/60 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>{wthSuccess}</span>
            </div>
          )}

          <form onSubmit={handleWithdrawalSubmit} className="space-y-4 max-w-xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Валюта списания:</label>
                <select
                  value={wthCurrencyId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setWthCurrencyId(id);
                    const curr = currencies.find((c) => c.id === id);
                    if (curr) setWthNetworkId(curr.networks[0].id);
                  }}
                  className="w-full py-2.5 px-3 bg-slate-900 border border-slate-700/80 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  {currencies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.symbol} (Баланс: {user.balances[c.id] || 0})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Сеть вывода:</label>
                <select
                  value={wthNetworkId}
                  onChange={(e) => setWthNetworkId(e.target.value)}
                  className="w-full py-2.5 px-3 bg-slate-900 border border-slate-700/80 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  {selectedWthCurrency.networks.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Available balance helper */}
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                Доступный баланс:{' '}
                <strong className="text-white font-mono">
                  {user.balances[selectedWthCurrency.id] || 0} {selectedWthCurrency.symbol}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setWthAmount((user.balances[selectedWthCurrency.id] || 0).toString())}
                className="text-emerald-400 hover:text-emerald-300 font-medium"
              >
                Вывести все (MAX)
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Сумма к выводу:</label>
              <input
                type="number"
                step="any"
                min="0"
                value={wthAmount}
                onChange={(e) => setWthAmount(e.target.value)}
                placeholder="100.00"
                className="w-full py-2.5 px-3.5 bg-slate-900 border border-slate-700/80 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {selectedWthCurrency.type === 'fiat'
                  ? 'Номер карты получателя РФ или телефон СБП:'
                  : `Адрес кошелька ${selectedWthCurrency.symbol} (${selectedWthNetwork.code}):`}
              </label>
              <input
                type="text"
                value={wthTargetAddress}
                onChange={(e) => setWthTargetAddress(e.target.value)}
                placeholder={selectedWthNetwork.addressHint}
                className="w-full py-2.5 px-3.5 bg-slate-900 border border-slate-700/80 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                required
              />
            </div>

            {selectedWthNetwork.requiresMemo && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Memo / Destination Tag (при выводе на биржу):
                </label>
                <input
                  type="text"
                  value={wthMemo}
                  onChange={(e) => setWthMemo(e.target.value)}
                  placeholder="Опционально"
                  className="w-full py-2.5 px-3.5 bg-slate-900 border border-slate-700/80 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            {/* Fee summary */}
            <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-1 text-xs text-slate-400">
              <div className="flex justify-between">
                <span>Комиссия блокчейн-сети:</span>
                <span className="font-mono text-slate-200">
                  {selectedWthNetwork.withdrawalFee} {selectedWthCurrency.symbol}
                </span>
              </div>
              <div className="flex justify-between font-medium">
                <span className="text-white">Будет отправлено на кошелек:</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {Math.max(0, (parseFloat(wthAmount) || 0) - selectedWthNetwork.withdrawalFee).toFixed(4)}{' '}
                  {selectedWthCurrency.symbol}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={user.withdrawalsFrozen}
              className={`w-full py-3.5 px-6 rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-2 ${
                user.withdrawalsFrozen
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-[#04120C]'
              }`}
            >
              <ArrowUpFromLine className="w-4 h-4" />
              <span>
                {user.withdrawalsFrozen ? 'Вывод средств заблокирован администратором' : 'Подтвердить вывод'}
              </span>
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: HISTORY (ИСТОРИЯ ОПЕРАЦИЙ) */}
      {activeTab === 'history' && (
        <div className="bg-[#0D1118] border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h3 className="text-base font-bold text-white">История депозитов и выводов аккаунта</h3>
            <button
              onClick={refreshHistory}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              title="Обновить"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3">
            {deposits.length === 0 && withdrawals.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Операций по аккаунту пока нет.
              </div>
            ) : (
              <>
                {/* Withdrawals */}
                {withdrawals.map((w) => (
                  <div
                    key={w.id}
                    className={`p-4 border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      w.status === 'in_dispute' || w.status === 'frozen_by_admin'
                        ? 'bg-amber-950/20 border-amber-800/50'
                        : 'bg-slate-900/80 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-white">{w.id}</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md uppercase ${
                            w.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : w.status === 'frozen_by_admin'
                              ? 'bg-red-500/20 text-red-400'
                              : w.status === 'in_dispute'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : w.status === 'rejected'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-slate-700/60 text-slate-300'
                          }`}
                        >
                          {w.status === 'frozen_by_admin'
                            ? 'Заморожено СБ'
                            : w.status === 'in_dispute'
                            ? 'Спор открыт'
                            : w.status === 'completed'
                            ? 'Выплачено'
                            : w.status === 'rejected'
                            ? 'Отклонено'
                            : 'В обработке'}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {new Date(w.createdAt).toLocaleString('ru-RU')}
                        </span>
                      </div>

                      <div className="text-xs text-slate-300">
                        Вывод: <strong className="font-mono text-red-400">-{w.amount} {w.currencyId.toUpperCase()}</strong>{' '}
                        {w.originalTargetAddress ? (
                          <>
                            на новый адрес <span className="font-mono text-[11px] text-emerald-300">{w.targetAddress}</span>{' '}
                            <span className="text-[11px] text-slate-500 line-through">({w.originalTargetAddress})</span>
                          </>
                        ) : (
                          <>
                            на <span className="font-mono text-[11px] text-slate-400">{w.targetAddress}</span>
                          </>
                        )}
                      </div>

                      {w.freezeReason && (
                        <p className="text-[11px] text-red-400">
                          Причина заморозки: {w.freezeReason}
                        </p>
                      )}

                      {w.providedReplacementAddress && w.status !== 'completed' && (
                        <div className="p-2 bg-cyan-950/40 border border-cyan-800/50 rounded-lg text-[11px] text-cyan-300">
                          ✓ Предоставлен новый адрес для выплаты:{' '}
                          <span className="font-mono font-bold text-white">{w.providedReplacementAddress}</span>
                          {w.clientDisputeComment && (
                            <span className="block text-slate-400 mt-0.5">Комментарий: {w.clientDisputeComment}</span>
                          )}
                        </div>
                      )}

                      {w.disputeResolutionNote && (
                        <p className="text-[11px] text-emerald-400">
                          ✓ Спор решен администратором: {w.disputeResolutionNote}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0 flex flex-col sm:items-end gap-2">
                      {(w.status === 'in_dispute' || w.status === 'frozen_by_admin') && (
                        <button
                          type="button"
                          onClick={() => handleOpenDisputeForm(w)}
                          className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold text-[11px] rounded-lg transition-all shadow-sm"
                        >
                          {w.providedReplacementAddress ? 'Изменить новый адрес' : 'Предоставить новый адрес'}
                        </button>
                      )}
                      {w.payoutTxHash && (
                        <span className="font-mono text-[10px] text-emerald-400 block truncate max-w-[160px]">
                          TX: {w.payoutTxHash.slice(0, 14)}...
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {/* Deposits */}
                {deposits.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-white">{d.id}</span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400">
                          {d.status === 'confirmed' ? 'Зачислено' : 'Ожидание'}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {new Date(d.createdAt).toLocaleString('ru-RU')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 mt-1">
                        Депозит: <strong className="font-mono text-emerald-400">+{d.amount} {d.currencyId.toUpperCase()}</strong>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {d.txHash && (
                        <span className="font-mono text-[10px] text-slate-400 block truncate max-w-[150px]">
                          TX: {d.txHash.slice(0, 14)}...
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {/* Switch Client Modal (For testing multiple accounts like Andrey vs Vladislav who has frozen withdrawals) */}
      {isSwitchingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-[#0D1118] border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Выбор тестового клиента</h3>
              <button
                onClick={() => setIsSwitchingUser(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Выберите пользователя для проверки кабинета с активными выводами или кабинета с заморозкой/спором:
            </p>

            <div className="space-y-2">
              {getAllUsers().map((u) => (
                <button
                  key={u.id}
                  onClick={() => handleSwitchUser(u)}
                  className={`w-full p-3 rounded-xl border text-left transition-colors flex items-center justify-between ${
                    u.id === user.id
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="font-bold text-xs text-white flex items-center gap-2">
                      <span>{u.name}</span>
                      <span className="font-mono text-[11px] text-slate-400">{u.id}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{u.email}</div>
                  </div>

                  <div className="text-right">
                    {u.withdrawalsFrozen ? (
                      <span className="text-[10px] text-red-400 font-semibold px-2 py-0.5 bg-red-500/10 rounded-md">
                        Вывод заморожен
                      </span>
                    ) : (
                      <span className="text-[10px] text-emerald-400 font-semibold px-2 py-0.5 bg-emerald-500/10 rounded-md">
                        Активен
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dispute Replacement Address Modal */}
      {isDisputeModalOpen && disputeTargetWithdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-[#0D1118] border border-amber-600/70 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-amber-400">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-bold text-white">
                  Предоставить адрес для разрешения спора ({disputeTargetWithdrawal.id})
                </h3>
              </div>
              <button
                onClick={() => setIsDisputeModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-1 text-xs text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Сумма к выплате:</span>
                <span className="font-mono font-bold text-emerald-400">
                  {disputeTargetWithdrawal.receiveAmount} {disputeTargetWithdrawal.currencyId.toUpperCase()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Исходный адрес:</span>
                <span className="font-mono text-slate-400 truncate max-w-[220px]">
                  {disputeTargetWithdrawal.targetAddress}
                </span>
              </div>
              {disputeTargetWithdrawal.freezeReason && (
                <div className="text-red-400 pt-1">
                  Причина заморозки: {disputeTargetWithdrawal.freezeReason}
                </div>
              )}
            </div>

            {disputeSuccessMsg ? (
              <div className="p-4 bg-emerald-950/50 border border-emerald-800/60 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <span>{disputeSuccessMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleSubmitDisputeAddress} className="space-y-3.5">
                {disputeErrorMsg && (
                  <div className="p-2.5 bg-red-950/40 border border-red-500/40 rounded-lg text-xs text-red-300">
                    {disputeErrorMsg}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-white mb-1.5">
                    Новый адрес кошелька или номер карты для выплаты:
                    <span className="text-emerald-400 ml-1">*</span>
                  </label>
                  <input
                    type="text"
                    value={replacementAddr}
                    onChange={(e) => setReplacementAddr(e.target.value)}
                    placeholder="Вставьте чистый проверенный адрес..."
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                    required
                    autoFocus
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Убедитесь, что кошелек поддерживает сеть {disputeTargetWithdrawal.networkId}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Memo / Destination Tag <span className="text-slate-500">(если требуется)</span>:
                  </label>
                  <input
                    type="text"
                    value={replacementMemo}
                    onChange={(e) => setReplacementMemo(e.target.value)}
                    placeholder="Необязательно"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Пояснение для финансового отдела:
                  </label>
                  <textarea
                    value={replacementComment}
                    onChange={(e) => setReplacementComment(e.target.value)}
                    rows={2}
                    placeholder="Например: Предоставил адрес с биржи OKX / подтверждение владения картой"
                    className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsDisputeModalOpen(false)}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs transition-colors shadow-lg"
                  >
                    Отправить адрес администратору
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
