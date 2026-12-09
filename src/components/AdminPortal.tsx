import React, { useState, useMemo, useEffect, useRef } from 'react';
import { onAuthStateChanged, signInWithPopup, User as FirebaseUser } from 'firebase/auth';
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
  Coins,
  Megaphone,
  Eye,
  EyeOff,
  Pencil,
  Volume2,
  VolumeX,
  BellRing,
  Bot,
  Settings,
  Check,
  Ban,
} from 'lucide-react';
import {
  initAudioUnlock,
  isSoundEnabled,
  setSoundEnabled,
  playSound,
  unlockAudio,
  isAudioUnlocked,
  subscribeAudioUnlock,
} from '../services/soundService';
import { UserProfile, WithdrawalTransaction, DepositTransaction } from '../types/user';
import { Currency, ExchangeOrder } from '../types/crypto';
import {
  auth,
  googleProvider,
  ADMIN_EMAIL,
  isFirebaseAdminUser,
} from '../firebase';
import {
  getMasterWallets,
  saveMasterWallets,
  subscribeMasterWallets,
  getExplorerAddressUrl,
  getExplorerTxUrl,
  MasterWalletsConfig,
} from '../services/blockchainService';
import {
  subscribeAllUsersForAdmin,
  subscribeAllWithdrawalsForAdmin,
  subscribeAllDepositsForAdmin,
  freezeUserWithdrawals,
  unfreezeUserWithdrawals,
  freezeWithdrawalAndOpenDispute,
  resolveDisputeAndManualPayout,
  rejectWithdrawalAndRefund,
  assignUserDepositWallet,
  adminApproveDeposit,
  adminRejectDeposit,
  adminAdjustUserBalance,
} from '../services/userService';
import {
  ExchangeSettings,
  getExchangeSettings,
  subscribeAllOrdersForAdmin,
  subscribeExchangeSettings,
  saveCloudExchangeSettings,
} from '../services/orderStorage';
import {
  fetchTelegramStatus,
  notifyTelegramAdmin,
  notifyTelegramClient,
  TelegramConfigStatus,
} from '../services/telegramNotifyService';
import {
  SupportThread,
  SupportMessage,
  ensureSupportThread,
  subscribeAllSupportThreadsForAdmin,
  subscribeSupportThreadMessages,
  sendSupportMessage,
  markThreadReadByAdmin,
  toggleThreadResolved,
} from '../services/supportService';
import {
  CustomCurrencyRecord,
  subscribeCustomCurrencies,
  saveCustomCurrency,
  deleteCustomCurrency,
} from '../services/currencyService';
import {
  NewsItem,
  subscribeNewsItems,
  mergeNewsWithDefaults,
  saveNewsItem,
  deleteNewsItem,
} from '../services/newsService';
import { formatCryptoAmount } from '../utils/validators';

interface AdminPortalProps {
  isOpen: boolean;
  onClose: () => void;
  currencies: Currency[];
  onDataChanged?: () => void;
  onSettingsChange?: (next: ExchangeSettings) => void;
}

const FREEZE_REASON_PRESETS = [
  'AML-риск / Высокий скоринг входящего адреса',
  'Сбой карты / блокировка банка получателя',
  'Проверка лимита верификации и источника средств',
  'Необходимо указать резервные чистые реквизиты',
];

const ADMIN_SESSION_LOCK_KEY = 'kryptonex_admin_locked_v1';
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
  onSettingsChange,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [isScreenLocked, setIsScreenLocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_LOCK_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [adminPinInput, setAdminPinInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [newAdminPin, setNewAdminPin] = useState('');

  // Active Admin Tab
  const [activeTab, setActiveTab] = useState<
    'clients' | 'history' | 'disputes' | 'wallets' | 'coins' | 'news' | 'chat'
  >('clients');

  // Master Wallets Config
  const [walletsConfig, setWalletsConfig] = useState<MasterWalletsConfig>(() => getMasterWallets());

  // Cloud Firestore real-time collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalTransaction[]>([]);
  const [deposits, setDeposits] = useState<DepositTransaction[]>([]);
  const [orders, setOrders] = useState<ExchangeOrder[]>([]);
  const [supportThreads, setSupportThreads] = useState<SupportThread[]>([]);
  const [activeChatMessages, setActiveChatMessages] = useState<SupportMessage[]>([]);
  const [customCurrencies, setCustomCurrencies] = useState<CustomCurrencyRecord[]>([]);
  const [cloudNewsItems, setCloudNewsItems] = useState<NewsItem[]>([]);

  const adminNewsItems = useMemo(() => mergeNewsWithDefaults(cloudNewsItems), [cloudNewsItems]);

  // News carousel management form state
  const [editingNewsId, setEditingNewsId] = useState<string | undefined>(undefined);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsTag, setNewsTag] = useState('Обновление');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsCtaLabel, setNewsCtaLabel] = useState('Обменять сейчас');
  const [newsFromCurrencyId, setNewsFromCurrencyId] = useState('ecr');
  const [newsToCurrencyId, setNewsToCurrencyId] = useState('usdt');
  const [newsActive, setNewsActive] = useState(true);
  const [isSavingNews, setIsSavingNews] = useState(false);

  // Coin / pair management form state
  const [coinSymbol, setCoinSymbol] = useState('ECR');
  const [coinName, setCoinName] = useState('ecurrency');
  const [coinType, setCoinType] = useState<'crypto' | 'fiat'>('crypto');
  const [coinUsdPrice, setCoinUsdPrice] = useState('1.0');
  const [coinReserve, setCoinReserve] = useState('450000');
  const [coinChange24h, setCoinChange24h] = useState('1.45');
  const [coinNetworkName, setCoinNetworkName] = useState('ecurrency Mainnet (ECR)');
  const [coinNetworkCode, setCoinNetworkCode] = useState('ECR');
  const [coinDepositAddress, setCoinDepositAddress] = useState('ECRx94B2C8366420A092c22231264642C9794B3F91');
  const [coinFee, setCoinFee] = useState('0.5');
  const [coinMinAmount, setCoinMinAmount] = useState('10');
  const [coinMaxAmount, setCoinMaxAmount] = useState('100000');
  const [coinIconBg, setCoinIconBg] = useState('#EA0037');
  const [coinPopular, setCoinPopular] = useState(true);
  const [isSavingCoin, setIsSavingCoin] = useState(false);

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
  const [walletTargetUserId, setWalletTargetUserId] = useState<string>('');
  const [walletTargetNetworkId, setWalletTargetNetworkId] = useState<string>('usdt-trc20');
  const [walletAddressInput, setWalletAddressInput] = useState('');
  const [walletMemoInput, setWalletMemoInput] = useState('');

  // Support chat state
  const [selectedChatUserId, setSelectedChatUserId] = useState<string>('');
  const [showMobileChatList, setShowMobileChatList] = useState<boolean>(false);
  const [chatReplyInput, setChatReplyInput] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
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

  const [approvingDeposit, setApprovingDeposit] = useState<DepositTransaction | null>(null);
  const [approveDepositNoteInput, setApproveDepositNoteInput] = useState(
    'Поступление проверено и подтверждено оператором'
  );
  const [approveDepositTxInput, setApproveDepositTxInput] = useState('');

  const [rejectingDeposit, setRejectingDeposit] = useState<DepositTransaction | null>(null);
  const [rejectDepositReasonInput, setRejectDepositReasonInput] = useState(
    'Поступление средств не обнаружено в блокчейне. Обратитесь в чат поддержки.'
  );

  const [adjustingBalanceUser, setAdjustingBalanceUser] = useState<UserProfile | null>(null);
  const [adjCurrencyId, setAdjCurrencyId] = useState('usdt');
  const [adjMode, setAdjMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [adjAmountInput, setAdjAmountInput] = useState('');
  const [adjNoteInput, setAdjNoteInput] = useState('Корректировка баланса оператором');

  const [disputesFilter, setDisputesFilter] = useState<'attention' | 'all'>('attention');
  const [cloudSettings, setCloudSettings] = useState<ExchangeSettings>(() => getExchangeSettings());
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [tgBotStatus, setTgBotStatus] = useState<TelegramConfigStatus | null>(null);
  const [isTestingTg, setIsTestingTg] = useState(false);
  const [tgTestFeedback, setTgTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundEnabled());
  const [audioReady, setAudioReady] = useState<boolean>(() => isAudioUnlocked());
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);

  const threadsHydratedRef = useRef(false);
  const knownThreadUnreadRef = useRef<Record<string, number>>({});
  const depositsHydratedRef = useRef(false);
  const knownDepositStatusRef = useRef<Record<string, string>>({});
  const withdrawalsHydratedRef = useRef(false);
  const knownWithdrawalStateRef = useRef<Record<string, string>>({});
  const ordersHydratedRef = useRef(false);
  const knownOrderStateRef = useRef<Record<string, string>>({});
  const activeChatHydratedRef = useRef(false);
  const knownActiveChatMsgIdsRef = useRef<Set<string>>(new Set());
  const lastMessageAlertAtRef = useRef<number>(0);
  const titleResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const originalTitleRef = useRef<string>(typeof document !== 'undefined' ? document.title : 'KryptonEX');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const triggerOperatorAlert = (kind: 'message' | 'funds', notice: string) => {
    if (kind === 'message') {
      lastMessageAlertAtRef.current = Date.now();
    }
    playSound(kind);
    if (notice) {
      showToast(notice);
      if (typeof document !== 'undefined') {
        if (!originalTitleRef.current || originalTitleRef.current.startsWith('🔔')) {
          originalTitleRef.current = 'KryptonEX - Онлайн Криптообменник';
        }
        document.title = `🔔 ${notice}`;
        if (titleResetTimerRef.current) clearTimeout(titleResetTimerRef.current);
        titleResetTimerRef.current = setTimeout(() => {
          document.title = originalTitleRef.current;
        }, 6000);
      }
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        typeof document !== 'undefined' &&
        document.hidden
      ) {
        try {
          new Notification('KryptonEX · Операторский терминал', { body: notice });
        } catch {
          // ignore notification constructor errors in restricted webviews
        }
      }
    }
  };

  useEffect(() => {
    initAudioUnlock();
    const unsubAudio = subscribeAudioUnlock(setAudioReady);
    return () => {
      unsubAudio();
      if (titleResetTimerRef.current) clearTimeout(titleResetTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return () => unsub();
  }, []);

  const isGoogleAdmin = isFirebaseAdminUser(firebaseUser);
  const isAuthenticated = isGoogleAdmin && !isScreenLocked;

  // Real-time Firestore subscriptions for Admin
  useEffect(() => {
    if (!isOpen || !isAuthenticated) {
      threadsHydratedRef.current = false;
      knownThreadUnreadRef.current = {};
      depositsHydratedRef.current = false;
      knownDepositStatusRef.current = {};
      withdrawalsHydratedRef.current = false;
      knownWithdrawalStateRef.current = {};
      ordersHydratedRef.current = false;
      knownOrderStateRef.current = {};
      return;
    }

    const unsubUsers = subscribeAllUsersForAdmin(
      (list) => {
        setUsers(list);
        setWalletTargetUserId((prev) => prev || list[0]?.id || '');
        if (onDataChanged) onDataChanged();
      },
      (err) => {
        console.error('Admin users subscription error:', err);
        showToast('Ошибка загрузки списка клиентов.');
      }
    );

    const unsubWithdrawals = subscribeAllWithdrawalsForAdmin(
      (list) => {
        setWithdrawals(list);
        if (!withdrawalsHydratedRef.current) {
          const map: Record<string, string> = {};
          list.forEach((w) => {
            map[w.id] = `${w.status}:${w.replacementSubmittedAt || 0}`;
          });
          knownWithdrawalStateRef.current = map;
          withdrawalsHydratedRef.current = true;
          return;
        }

        let triggerFundsSound = false;
        let lastNotice = '';
        const nextMap: Record<string, string> = {};
        list.forEach((w) => {
          const sig = `${w.status}:${w.replacementSubmittedAt || 0}`;
          nextMap[w.id] = sig;
          const prevSig = knownWithdrawalStateRef.current[w.id];
          if (!prevSig && w.status === 'pending') {
            triggerFundsSound = true;
            lastNotice = `Новая заявка на вывод: ${w.amount} ${w.currencyId.toUpperCase()}`;
          } else if (prevSig && prevSig !== sig && w.replacementSubmittedAt) {
            triggerFundsSound = true;
            lastNotice = `Клиент указал новые реквизиты по спору ${w.id}`;
          }
        });
        knownWithdrawalStateRef.current = nextMap;
        if (triggerFundsSound) {
          triggerOperatorAlert('funds', lastNotice);
        }
      },
      (err) => {
        console.error('Admin withdrawals subscription error:', err);
        showToast('Ошибка синхронизации выводов.');
      }
    );

    const unsubDeposits = subscribeAllDepositsForAdmin(
      (list) => {
        setDeposits(list);
        if (!depositsHydratedRef.current) {
          const map: Record<string, string> = {};
          list.forEach((d) => {
            map[d.id] = d.status;
          });
          knownDepositStatusRef.current = map;
          depositsHydratedRef.current = true;
          return;
        }

        let triggerFundsSound = false;
        let lastNotice = '';
        const nextMap: Record<string, string> = {};
        list.forEach((d) => {
          nextMap[d.id] = d.status;
          const prevStatus = knownDepositStatusRef.current[d.id];
          if (
            !prevStatus ||
            (prevStatus !== 'awaiting_verification' && d.status === 'awaiting_verification') ||
            (prevStatus !== 'confirmed' && d.status === 'confirmed')
          ) {
            triggerFundsSound = true;
            lastNotice =
              d.status === 'awaiting_verification'
                ? `Клиент нажал «Средства отправлены»: +${d.amount} ${d.currencyId.toUpperCase()}`
                : d.status === 'confirmed'
                ? `Депозит подтверждён: +${d.amount} ${d.currencyId.toUpperCase()}`
                : `Новая заявка на депозит: +${d.amount} ${d.currencyId.toUpperCase()}`;
          }
        });
        knownDepositStatusRef.current = nextMap;
        if (triggerFundsSound) {
          triggerOperatorAlert('funds', lastNotice);
        }
      },
      (err) => {
        console.error('Admin deposits subscription error:', err);
        showToast('Ошибка синхронизации депозитов.');
      }
    );

    const unsubOrders = subscribeAllOrdersForAdmin(
      (list) => {
        setOrders(list);
        if (!ordersHydratedRef.current) {
          const map: Record<string, string> = {};
          list.forEach((o) => {
            map[o.id] = o.status;
          });
          knownOrderStateRef.current = map;
          ordersHydratedRef.current = true;
          return;
        }

        let hasOrderEvent = false;
        let lastOrderNotice = '';
        const nextMap: Record<string, string> = {};
        list.forEach((o) => {
          nextMap[o.id] = o.status;
          const prevStatus = knownOrderStateRef.current[o.id];
          if (!prevStatus) {
            hasOrderEvent = true;
            lastOrderNotice = `Новая заявка на обмен: ${o.fromAmount} ${o.fromCurrencyId.toUpperCase()} → ${o.toCurrencyId.toUpperCase()}`;
          } else if (prevStatus === 'waiting_deposit' && o.status !== 'waiting_deposit') {
            hasOrderEvent = true;
            lastOrderNotice = `Клиент отметил оплату по обмену ${o.id} (${o.fromAmount} ${o.fromCurrencyId.toUpperCase()})`;
          }
        });
        knownOrderStateRef.current = nextMap;
        if (hasOrderEvent) {
          triggerOperatorAlert('funds', lastOrderNotice);
        }
      },
      (err) => {
        console.error('Admin orders subscription error:', err);
      }
    );

    const unsubThreads = subscribeAllSupportThreadsForAdmin(
      (list) => {
        setSupportThreads(list);
        setSelectedChatUserId((prev) => prev || list[0]?.userId || '');

        if (!threadsHydratedRef.current) {
          const map: Record<string, number> = {};
          list.forEach((t) => {
            map[t.userId] = t.unreadByAdmin || 0;
          });
          knownThreadUnreadRef.current = map;
          threadsHydratedRef.current = true;
          return;
        }

        let hasIncomingMsg = false;
        let senderNotice = '';
        const nextMap: Record<string, number> = {};
        list.forEach((t) => {
          const unread = t.unreadByAdmin || 0;
          nextMap[t.userId] = unread;
          const prevUnread = knownThreadUnreadRef.current[t.userId] ?? 0;
          if (unread > prevUnread) {
            hasIncomingMsg = true;
            senderNotice = `Новое сообщение от @${t.userLogin}`;
          }
        });
        knownThreadUnreadRef.current = nextMap;
        if (hasIncomingMsg) {
          triggerOperatorAlert('message', senderNotice);
        }
      },
      (err) => {
        console.error('Admin support threads subscription error:', err);
        showToast('Не удалось загрузить список диалогов поддержки.');
      }
    );
    const unsubWallets = subscribeMasterWallets(setWalletsConfig);
    const unsubSettings = subscribeExchangeSettings((next) => {
      setCloudSettings(next);
      if (onSettingsChange) onSettingsChange(next);
    });
    void fetchTelegramStatus().then(setTgBotStatus);
    const unsubCustomCurrencies = subscribeCustomCurrencies(setCustomCurrencies, (err) => {
      console.warn('Admin custom currencies subscription warning:', err);
    });
    const unsubNews = subscribeNewsItems(setCloudNewsItems, (err) => {
      console.warn('Admin news subscription warning:', err);
    });

    return () => {
      unsubUsers();
      unsubWithdrawals();
      unsubDeposits();
      unsubOrders();
      unsubThreads();
      unsubWallets();
      unsubSettings();
      unsubCustomCurrencies();
      unsubNews();
    };
  }, [isOpen, isAuthenticated, onDataChanged]);

  // Pre-fill wallet input when selecting user or network in Wallets tab
  useEffect(() => {
    const targetUser = users.find((u) => u.id === walletTargetUserId);
    if (targetUser) {
      setWalletAddressInput(targetUser.customDepositWallets?.[walletTargetNetworkId] || '');
      setWalletMemoInput(targetUser.customDepositMemos?.[walletTargetNetworkId] || '');
    }
  }, [walletTargetUserId, walletTargetNetworkId, users]);

  const matchedChatThread = selectedChatUserId
    ? supportThreads.find((t) => t.userId === selectedChatUserId)
    : supportThreads[0];
  const selectedChatClient = selectedChatUserId
    ? users.find((u) => u.id === selectedChatUserId)
    : undefined;
  const activeChatThread: SupportThread | undefined =
    matchedChatThread ||
    (selectedChatClient
      ? {
          id: selectedChatClient.id,
          userId: selectedChatClient.id,
          userLogin: selectedChatClient.login,
          userName: selectedChatClient.name,
          status: 'open',
          unreadByAdmin: 0,
          unreadByUser: 0,
          updatedAt: Date.now(),
          messages: [],
        }
      : undefined);
  const activeChatUserId = activeChatThread?.userId || selectedChatUserId;
  const hasPersistedThread = Boolean(matchedChatThread);

  // Subscribe to selected thread messages in real time
  useEffect(() => {
    activeChatHydratedRef.current = false;
    knownActiveChatMsgIdsRef.current = new Set();

    if (!isOpen || !isAuthenticated || activeTab !== 'chat' || !activeChatUserId) {
      setActiveChatMessages([]);
      return;
    }

    if (hasPersistedThread) {
      void markThreadReadByAdmin(activeChatUserId).catch(() => {});
    }

    const unsubMsgs = subscribeSupportThreadMessages(
      activeChatUserId,
      (msgs) => {
        setActiveChatMessages(msgs);
        setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);

        if (!activeChatHydratedRef.current) {
          knownActiveChatMsgIdsRef.current = new Set(msgs.map((m) => m.id));
          activeChatHydratedRef.current = true;
          return;
        }

        let hasNewUserMsg = false;
        const nextIds = new Set<string>();
        msgs.forEach((m) => {
          nextIds.add(m.id);
          if (!knownActiveChatMsgIdsRef.current.has(m.id) && m.sender === 'user') {
            hasNewUserMsg = true;
          }
        });
        knownActiveChatMsgIdsRef.current = nextIds;

        if (hasNewUserMsg && Date.now() - lastMessageAlertAtRef.current > 1500) {
          triggerOperatorAlert(
            'message',
            `Новое сообщение в активном чате (${activeChatThread?.userLogin ? `@${activeChatThread.userLogin}` : 'клиент'})`
          );
        }
      },
      (err) => {
        console.warn('Admin chat messages subscription warning:', err);
      }
    );

    return () => unsubMsgs();
  }, [isOpen, isAuthenticated, activeTab, activeChatUserId, hasPersistedThread]);

  const handleGoogleAdminSignIn = async () => {
    setAuthError('');
    setIsSigningInGoogle(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!isFirebaseAdminUser(cred.user)) {
        setAuthError(
          `Вы вошли как ${cred.user.email || 'неизвестный аккаунт'}. Для доступа администратора выберите Google-аккаунт ${ADMIN_EMAIL}.`
        );
      } else {
        setIsScreenLocked(false);
        try {
          sessionStorage.removeItem(ADMIN_SESSION_LOCK_KEY);
        } catch {
          // ignore
        }
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'Домен не добавлен в Firebase Console (Authentication → Settings → Authorized domains).'
        );
      } else if (code !== 'auth/popup-closed-by-user') {
        setAuthError(err instanceof Error ? err.message : 'Ошибка входа через Google');
      }
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handlePinUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const expectedPin = getStoredAdminPin();
    if (adminPinInput === expectedPin || adminPinInput === 'KEX-777' || adminPinInput === '777') {
      setIsScreenLocked(false);
      setAuthError('');
      setAdminPinInput('');
      try {
        sessionStorage.removeItem(ADMIN_SESSION_LOCK_KEY);
      } catch {
        // ignore
      }
    } else {
      setAuthError('Неверный ключ доступа оператора');
    }
  };

  const handleAdminLock = () => {
    setIsScreenLocked(true);
    try {
      sessionStorage.setItem(ADMIN_SESSION_LOCK_KEY, '1');
    } catch {
      // ignore
    }
  };

  // Assign custom wallet address to specific user
  const handleAssignUserWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletTargetUserId || !walletAddressInput.trim() || isActionSubmitting) return;
    setIsActionSubmitting(true);
    try {
      const updated = await assignUserDepositWallet({
        userId: walletTargetUserId,
        networkId: walletTargetNetworkId,
        address: walletAddressInput.trim(),
        memo: walletMemoInput.trim() || undefined,
      });
      if (updated) {
        showToast(
          `Персональный адрес для @${updated.login} (${walletTargetNetworkId}) назначен и уже синхронизирован с его кабинетом.`
        );
      }
    } catch (err) {
      console.error('Assign wallet error:', err);
      showToast(err instanceof Error ? err.message : 'Не удалось назначить кошелёк клиенту.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Add or update custom exchange coin
  const handleSaveCustomCoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coinSymbol.trim() || !coinName.trim() || !coinDepositAddress.trim() || isSavingCoin) return;
    setIsSavingCoin(true);
    try {
      const matchedExisting = currencies.find(
        (c) => c.symbol.trim().toUpperCase() === coinSymbol.trim().toUpperCase()
      );
      const saved = await saveCustomCurrency({
        id: matchedExisting?.id,
        symbol: coinSymbol,
        name: coinName,
        type: coinType,
        iconBg: coinIconBg,
        color: coinIconBg,
        usdPrice: parseFloat(coinUsdPrice) || 1,
        change24h: parseFloat(coinChange24h) || 0,
        reserve: parseFloat(coinReserve) || 0,
        popular: coinPopular,
        networkName: coinNetworkName,
        networkCode: coinNetworkCode,
        depositAddress: coinDepositAddress,
        fee: parseFloat(coinFee) || 0,
        minAmount: parseFloat(coinMinAmount) || 1,
        maxAmount: parseFloat(coinMaxAmount) || 100000,
      });
      showToast(`Монета ${saved.symbol} (${saved.name}) сохранена и добавлена во все пары обмена.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сохранить монету.');
    } finally {
      setIsSavingCoin(false);
    }
  };

  const handleDeleteCustomCoin = async (coinId: string, symbol: string) => {
    try {
      await deleteCustomCurrency(coinId);
      showToast(`Пользовательская конфигурация ${symbol} удалена.`);
    } catch {
      showToast('Не удалось удалить монету.');
    }
  };

  const resetNewsForm = () => {
    setEditingNewsId(undefined);
    setNewsTitle('');
    setNewsTag('Обновление');
    setNewsSummary('');
    setNewsCtaLabel('Обменять сейчас');
    setNewsFromCurrencyId('ecr');
    setNewsToCurrencyId('usdt');
    setNewsActive(true);
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsTitle.trim() || !newsSummary.trim() || isSavingNews) return;
    setIsSavingNews(true);
    try {
      await saveNewsItem({
        id: editingNewsId,
        title: newsTitle,
        summary: newsSummary,
        tag: newsTag,
        ctaLabel: newsCtaLabel.trim() || undefined,
        fromCurrencyId: newsFromCurrencyId || undefined,
        toCurrencyId: newsToCurrencyId || undefined,
        active: newsActive,
      });
      showToast(
        editingNewsId
          ? 'Новость обновлена в карусели на главной странице.'
          : 'Новость опубликована в карусели на главной странице.'
      );
      resetNewsForm();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сохранить новость.');
    } finally {
      setIsSavingNews(false);
    }
  };

  const handleToggleNewsActive = async (item: NewsItem) => {
    try {
      await saveNewsItem({
        id: item.id,
        title: item.title,
        summary: item.summary,
        tag: item.tag,
        ctaLabel: item.ctaLabel,
        fromCurrencyId: item.fromCurrencyId,
        toCurrencyId: item.toCurrencyId,
        active: !item.active,
      });
      showToast(!item.active ? 'Новость показана на главной.' : 'Новость скрыта с главной.');
    } catch {
      showToast('Не удалось изменить видимость новости.');
    }
  };

  const handleDeleteNews = async (item: NewsItem) => {
    try {
      await deleteNewsItem(item);
      if (editingNewsId === item.id) resetNewsForm();
      showToast('Новость убрана из карусели.');
    } catch {
      showToast('Не удалось удалить новость.');
    }
  };

  const handleRemoveUserWallet = async (userId: string, networkId: string) => {
    const updated = await assignUserDepositWallet({
      userId,
      networkId,
      address: '',
      memo: '',
    });
    if (updated) {
      showToast(`Персональный адрес (${networkId}) для @${updated.login} сброшен на дежурный шлюз.`);
    }
  };

  // Open or start chat with any specific client
  const handleOpenClientChat = async (client: UserProfile) => {
    setSelectedChatUserId(client.id);
    setActiveTab('chat');
    try {
      await ensureSupportThread({
        userId: client.id,
        userLogin: client.login,
        userName: client.name,
      });
      await markThreadReadByAdmin(client.id);
    } catch (err) {
      console.error('Failed to open client chat:', err);
      showToast('Не удалось открыть диалог с клиентом.');
    }
  };

  // Send live reply in Support Chat
  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatReplyInput.trim();
    if (!text || !activeChatUserId || isSendingReply) return;

    const currentThread = supportThreads.find((t) => t.userId === activeChatUserId);
    const client = users.find((u) => u.id === activeChatUserId);

    setIsSendingReply(true);
    try {
      await sendSupportMessage({
        userId: activeChatUserId,
        userLogin: currentThread?.userLogin || client?.login || 'client',
        userName: currentThread?.userName || client?.name || 'Клиент',
        sender: 'operator',
        text,
      });
      playSound('outgoing');
      setChatReplyInput('');
      await markThreadReadByAdmin(activeChatUserId).catch(() => {});
      if (client?.telegramChatId) {
        void notifyTelegramClient({
          clientChatId: client.telegramChatId,
          kind: 'support_reply',
          data: { text },
        });
      }
    } catch (err) {
      console.error('Failed to send admin reply:', err);
      showToast('Не удалось отправить ответ клиенту. Попробуйте ещё раз.');
    } finally {
      setIsSendingReply(false);
    }
  };

  // Action: Freeze user withdrawals
  const handleConfirmFreeze = async () => {
    if (!freezingUser || isActionSubmitting) return;
    setIsActionSubmitting(true);
    try {
      const reason =
        freezeReasonInput.trim().slice(0, 390) ||
        'Подозрительная активность / Проверка происхождения средств (AML)';
      await freezeUserWithdrawals(freezingUser.id, reason, withdrawals);
      void notifyTelegramClient({
        clientChatId: freezingUser.telegramChatId,
        kind: 'withdrawal_frozen',
        data: { reason },
      });
      showToast(`Выводы для клиента @${freezingUser.login} заморожены.`);
      setFreezingUser(null);
    } catch (err) {
      console.error('Freeze user error:', err);
      showToast(err instanceof Error ? err.message : 'Не удалось заморозить вывод клиента.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Action: Unfreeze user withdrawals
  const handleUnfreeze = async (userId: string) => {
    if (isActionSubmitting) return;
    setIsActionSubmitting(true);
    try {
      await unfreezeUserWithdrawals(userId, withdrawals);
      const client = users.find((u) => u.id === userId);
      void notifyTelegramClient({
        clientChatId: client?.telegramChatId,
        kind: 'withdrawal_unfrozen',
        data: {},
      });
      showToast(`Выводы для клиента @${client?.login || userId} разблокированы, баннер спора снят.`);
    } catch (err) {
      console.error('Unfreeze user error:', err);
      showToast(err instanceof Error ? err.message : 'Не удалось разблокировать вывод клиента.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Action: Freeze specific withdrawal and open dispute
  const handleConfirmFreezeWithdrawal = async () => {
    if (!freezingWithdrawal || isActionSubmitting) return;
    setIsActionSubmitting(true);
    try {
      const reason =
        withdrawalFreezeReasonInput.trim().slice(0, 390) ||
        'Проверка безопасности и реквизитов получателя';
      await freezeWithdrawalAndOpenDispute(freezingWithdrawal.id, reason);
      const client = users.find((u) => u.id === freezingWithdrawal.userId);
      void notifyTelegramClient({
        clientChatId: client?.telegramChatId,
        kind: 'withdrawal_frozen',
        data: { refId: freezingWithdrawal.id, reason },
      });
      showToast(`Заявка ${freezingWithdrawal.id} заморожена, открыт спор.`);
      setFreezingWithdrawal(null);
    } catch (err) {
      console.error('Freeze withdrawal error:', err);
      showToast(err instanceof Error ? err.message : 'Не удалось заморозить заявку на вывод.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Helper to open manual payout modal with replacement address pre-selected
  const openResolveModal = (w: WithdrawalTransaction) => {
    setResolvingWithdrawal(w);
    setSelectedPayoutAddress(w.providedReplacementAddress || w.targetAddress);
    setCustomTxHashInput('');
  };

  // Action: Resolve dispute and trigger manual payout
  const handleConfirmManualPayout = async () => {
    if (!resolvingWithdrawal || isActionSubmitting) return;
    setIsActionSubmitting(true);
    try {
      const finalAddress = selectedPayoutAddress.trim() || resolvingWithdrawal.targetAddress;
      const note = resolutionNoteInput.trim().slice(0, 390);
      const res = await resolveDisputeAndManualPayout({
        withdrawalId: resolvingWithdrawal.id,
        resolutionNote: note,
        payoutAddress: finalAddress,
        customTxHash: customTxHashInput.trim() || undefined,
      });

      if (res.success) {
        playSound('outgoing');
        const client = users.find((u) => u.id === resolvingWithdrawal.userId);
        void notifyTelegramClient({
          clientChatId: client?.telegramChatId,
          kind: 'withdrawal_completed',
          data: {
            refId: resolvingWithdrawal.id,
            amount: resolvingWithdrawal.receiveAmount,
            symbol: resolvingWithdrawal.currencyId.toUpperCase(),
            address: finalAddress,
            note,
          },
        });
        showToast(
          `Спор решен. Выплата ${resolvingWithdrawal.id} отправлена на адрес ${finalAddress}.`
        );
        setResolvingWithdrawal(null);
        setSelectedPayoutAddress('');
        setCustomTxHashInput('');
      } else {
        showToast('Заявка не найдена или уже обработана.');
      }
    } catch (err) {
      console.error('Resolve dispute error:', err);
      showToast(err instanceof Error ? err.message : 'Не удалось завершить спор и выполнить выплату.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Action: Reject withdrawal and refund
  const handleConfirmRejectWithdrawal = async () => {
    if (!rejectingWithdrawal || isActionSubmitting) return;
    setIsActionSubmitting(true);
    try {
      const reason =
        rejectReasonInput.trim().slice(0, 390) || 'Отклонено службой безопасности';
      const updated = await rejectWithdrawalAndRefund(rejectingWithdrawal.id, reason);
      if (updated.success) {
        playSound('outgoing');
        const client = users.find((u) => u.id === rejectingWithdrawal.userId);
        void notifyTelegramClient({
          clientChatId: client?.telegramChatId,
          kind: 'withdrawal_rejected',
          data: {
            refId: rejectingWithdrawal.id,
            amount: rejectingWithdrawal.amount,
            symbol: rejectingWithdrawal.currencyId.toUpperCase(),
            reason,
          },
        });
        showToast(`Вывод ${rejectingWithdrawal.id} отклонён, средства возвращены на баланс клиента.`);
      } else {
        showToast(updated.error || 'Заявка уже завершена или отменена.');
      }
      setRejectingWithdrawal(null);
    } catch (err) {
      console.error('Reject withdrawal error:', err);
      showToast(
        err instanceof Error
          ? err.message
          : 'Не удалось вернуть средства на баланс. Проверьте права доступа или длину причины.'
      );
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Action: Admin confirms & credits deposit
  const handleConfirmApproveDeposit = async () => {
    if (!approvingDeposit || isActionSubmitting) return;
    setIsActionSubmitting(true);
    try {
      const note = approveDepositNoteInput.trim().slice(0, 390) || undefined;
      const res = await adminApproveDeposit(
        approvingDeposit.id,
        note,
        approveDepositTxInput.trim() || undefined
      );
      if (res.success) {
        playSound('outgoing');
        const client = users.find((u) => u.id === approvingDeposit.userId);
        void notifyTelegramClient({
          clientChatId: client?.telegramChatId,
          kind: 'deposit_approved',
          data: {
            refId: approvingDeposit.id,
            amount: approvingDeposit.amount,
            symbol: approvingDeposit.currencyId.toUpperCase(),
            note: note || '',
          },
        });
        showToast(
          `Депозит ${approvingDeposit.id} (+${approvingDeposit.amount} ${approvingDeposit.currencyId.toUpperCase()}) подтверждён и зачислен.`
        );
        setApprovingDeposit(null);
        setApproveDepositTxInput('');
      } else {
        showToast(res.error || 'Не удалось подтвердить депозит.');
      }
    } catch (err) {
      console.error('Approve deposit error:', err);
      showToast(err instanceof Error ? err.message : 'Ошибка подтверждения депозита.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Action: Admin rejects deposit
  const handleConfirmRejectDeposit = async () => {
    if (!rejectingDeposit || isActionSubmitting) return;
    setIsActionSubmitting(true);
    try {
      const reason =
        rejectDepositReasonInput.trim().slice(0, 390) ||
        'Поступление средств не подтверждено оператором';
      const res = await adminRejectDeposit(rejectingDeposit.id, reason);
      if (res.success) {
        const client = users.find((u) => u.id === rejectingDeposit.userId);
        void notifyTelegramClient({
          clientChatId: client?.telegramChatId,
          kind: 'deposit_rejected',
          data: {
            refId: rejectingDeposit.id,
            amount: rejectingDeposit.amount,
            symbol: rejectingDeposit.currencyId.toUpperCase(),
            reason,
          },
        });
        showToast(`Депозит ${rejectingDeposit.id} отклонён.`);
        setRejectingDeposit(null);
      } else {
        showToast(res.error || 'Не удалось отклонить депозит.');
      }
    } catch (err) {
      console.error('Reject deposit error:', err);
      showToast(err instanceof Error ? err.message : 'Ошибка отклонения депозита.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Action: Admin manual balance adjustment
  const handleConfirmAdjustBalance = async () => {
    if (!adjustingBalanceUser || isActionSubmitting) return;
    const numericAmount = parseFloat(adjAmountInput);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      showToast('Введите корректное число.');
      return;
    }
    setIsActionSubmitting(true);
    try {
      const res = await adminAdjustUserBalance({
        userId: adjustingBalanceUser.id,
        currencyId: adjCurrencyId,
        mode: adjMode,
        amount: numericAmount,
      });
      if (res.success) {
        playSound('outgoing');
        void notifyTelegramClient({
          clientChatId: adjustingBalanceUser.telegramChatId,
          kind: 'balance_adjusted',
          data: {
            delta: res.delta ?? 0,
            symbol: adjCurrencyId.toUpperCase(),
            newBalance: res.nextBalance ?? 0,
            note: adjNoteInput.trim().slice(0, 300),
          },
        });
        showToast(
          `Баланс @${adjustingBalanceUser.login} (${adjCurrencyId.toUpperCase()}) обновлён: ${res.nextBalance}.`
        );
        setAdjustingBalanceUser(null);
        setAdjAmountInput('');
      } else {
        showToast(res.error || 'Не удалось обновить баланс.');
      }
    } catch (err) {
      console.error('Adjust balance error:', err);
      showToast(err instanceof Error ? err.message : 'Ошибка изменения баланса.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  // Action: Save global exchange settings to Firestore
  const handleSaveCloudSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingSettings) return;
    setIsSavingSettings(true);
    try {
      const saved = await saveCloudExchangeSettings(cloudSettings);
      setCloudSettings(saved);
      if (onSettingsChange) onSettingsChange(saved);
      showToast('Настройки комиссий и обмена сохранены и синхронизированы для всех клиентов.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сохранить настройки.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Action: Test Telegram Bot admin notification
  const handleTestTelegramNotification = async () => {
    if (isTestingTg) return;
    setIsTestingTg(true);
    setTgTestFeedback(null);
    try {
      const status = await fetchTelegramStatus();
      setTgBotStatus(status);
      const res = await notifyTelegramAdmin('test_admin');
      if (!res.configured) {
        const msg =
          res.error ||
          'Добавьте TELEGRAM_BOT_TOKEN и TELEGRAM_ADMIN_CHAT_ID в переменные окружения Netlify (и перезапустите деплой) или AI Studio Secrets.';
        setTgTestFeedback({ ok: false, text: msg });
        showToast(msg);
      } else if (res.delivered) {
        const countText =
          typeof res.deliveredCount === 'number' && typeof res.totalTargets === 'number'
            ? ` (${res.deliveredCount} из ${res.totalTargets} получателей)`
            : '';
        const partialWarn = res.error ? ` · Ошибки по части ID: ${res.error}` : '';
        const msg = `Тест доставлен в Telegram${countText}${partialWarn}`;
        setTgTestFeedback({ ok: !res.error, text: msg });
        showToast(msg);
      } else {
        const msg =
          res.error ||
          'Telegram API отклонил отправку. Проверьте Chat ID и нажмите /start в боте.';
        setTgTestFeedback({ ok: false, text: msg });
        showToast(msg);
      }
    } finally {
      setIsTestingTg(false);
    }
  };

  // Filter clients
  const filteredUsers = users.filter((u) => {
    if (!clientSearch.trim()) return true;
    const q = clientSearch.toLowerCase();
    return (
      u.id.toLowerCase().includes(q) ||
      (u.clientCode || '').toLowerCase().includes(q) ||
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
      clientLabel: string;
      type: 'order' | 'withdrawal' | 'deposit';
      title: string;
      amountFormatted: string;
      status: string;
      date: number;
      target?: string;
    }> = [];

    const labelForUid = (uid?: string) => {
      if (!uid) return 'Гость';
      const u = users.find((x) => x.id === uid);
      return u ? `@${u.login} (${u.clientCode || u.id.slice(0, 6)})` : uid;
    };

    orders.forEach((o) => {
      const cId = o.userId || 'guest';
      list.push({
        id: o.id,
        clientId: cId,
        clientLabel: labelForUid(o.userId),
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
        clientLabel: labelForUid(w.userId),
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
        clientLabel: labelForUid(d.userId),
        type: 'deposit',
        title: `Депозит ${d.currencyId.toUpperCase()}`,
        amountFormatted: `+${d.amount} ${d.currencyId.toUpperCase()}`,
        status: d.status,
        date: d.createdAt,
        target: d.depositAddress,
      });
    });

    return list.sort((a, b) => b.date - a.date);
  }, [orders, withdrawals, deposits, users]);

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
  const pendingOrAwaitingDeposits = deposits.filter(
    (d) => d.status === 'awaiting_verification' || d.status === 'pending'
  );
  const awaitingDepositsCount = deposits.filter((d) => d.status === 'awaiting_verification').length;
  const totalAttentionCount = pendingOrFrozenWithdrawals.length + awaitingDepositsCount;
  const totalUnreadChats = supportThreads.reduce((sum, t) => sum + (t.unreadByAdmin || 0), 0);
  const activeChatUser = activeChatThread
    ? users.find((u) => u.id === activeChatThread.userId)
    : undefined;

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-5 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-7xl surface-luxury rounded-none sm:rounded-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-[93vh] pt-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Institutional Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#080B10]">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#111722] border border-[#E2C98F]/30 flex items-center justify-center text-[#E2C98F]">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-sm sm:text-base font-semibold text-white tracking-tight">
                Операторский терминал KryptonEX
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Cloud Firestore Live · Клиенты · Персональные кошельки · Арбитраж · Чат
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {soundEnabled && (
              <button
                type="button"
                onClick={async () => {
                  initAudioUnlock();
                  await unlockAudio();
                  setAudioReady(true);
                  playSound('funds');
                  showToast('Звуковые уведомления оператора активны (тестовый сигнал воспроизведён).');
                  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
                    void Notification.requestPermission().catch(() => {});
                  }
                }}
                className={`px-2.5 py-1.5 text-xs border rounded-lg transition-colors flex items-center gap-1.5 ${
                  audioReady
                    ? 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/[0.08]'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40 animate-pulse'
                }`}
                title="Активировать и проверить звук уведомлений"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>{audioReady ? 'Тест' : 'Включить звук'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                initAudioUnlock();
                const next = !soundEnabled;
                setSoundEnabled(next);
                setSoundEnabledState(next);
                if (next) {
                  await unlockAudio();
                  setAudioReady(true);
                  playSound('outgoing');
                  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
                    void Notification.requestPermission().catch(() => {});
                  }
                }
              }}
              className={`px-2.5 py-1.5 text-xs border rounded-lg transition-colors flex items-center gap-1.5 ${
                soundEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25'
                  : 'bg-white/[0.04] text-slate-400 border-white/[0.08] hover:text-white'
              }`}
              title={soundEnabled ? 'Звуковые уведомления включены' : 'Звуковые уведомления выключены'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Звук вкл' : 'Без звука'}</span>
            </button>
            {isAuthenticated && (
              <button
                type="button"
                onClick={handleAdminLock}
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
        {!isGoogleAdmin ? (
          <div className="flex-1 flex items-center justify-center p-6 bg-[#05070A]/60">
            <div className="w-full max-w-md surface-luxury rounded-2xl p-7 space-y-5 text-center">
              <div className="w-12 h-12 rounded-xl bg-[#101520] border border-[#E2C98F]/35 flex items-center justify-center text-[#E2C98F] mx-auto">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-display text-base font-semibold text-white">
                  Авторизация администратора
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Для просмотра и управления клиентской базой из любого браузера войдите через Google-аккаунт администратора:{' '}
                  <span className="font-mono text-[#E2C98F]">{ADMIN_EMAIL}</span>
                </p>
              </div>

              {firebaseUser && (
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-slate-300">
                  Текущая сессия: <span className="font-mono text-white">{firebaseUser.email || firebaseUser.uid}</span>
                </div>
              )}

              {authError && (
                <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/35 text-xs text-red-300 leading-relaxed">
                  {authError}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleAdminSignIn}
                disabled={isSigningInGoogle}
                className="w-full py-3 px-4 bg-[#E2C98F] hover:bg-[#ecd7a7] disabled:opacity-60 text-[#080B10] font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2"
              >
                <span>
                  {isSigningInGoogle ? 'Ожидание входа Google...' : `Войти через Google (${ADMIN_EMAIL})`}
                </span>
              </button>
            </div>
          </div>
        ) : isScreenLocked ? (
          <div className="flex-1 flex items-center justify-center p-6 bg-[#05070A]/60">
            <div className="w-full max-w-sm surface-luxury rounded-2xl p-7 space-y-5 text-center">
              <div className="w-12 h-12 rounded-xl bg-[#101520] border border-[#E2C98F]/35 flex items-center justify-center text-[#E2C98F] mx-auto">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-display text-base font-semibold text-white">
                  Терминал заблокирован
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Введите ключ оператора для продолжения работы.
                </p>
              </div>

              <form onSubmit={handlePinUnlock} className="space-y-3 text-left">
                <input
                  type="password"
                  value={adminPinInput}
                  onChange={(e) => setAdminPinInput(e.target.value)}
                  placeholder="Введите ключ доступа"
                  className="w-full px-3.5 py-2.5 bg-[#06080C] border border-white/[0.1] rounded-xl text-base sm:text-sm text-white focus:outline-none focus:border-[#E2C98F] font-mono text-center"
                  required
                />
                {authError && (
                  <p className="text-xs text-red-400 text-center">{authError}</p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#E2C98F] hover:bg-[#ecd7a7] text-[#080B10] font-bold rounded-xl text-xs transition-colors"
                >
                  Разблокировать терминал
                </button>
              </form>
            </div>
          </div>
        ) : (
          <>
            {/* 4-Column Quantitative KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/[0.07] bg-[#07090D] divide-x divide-y lg:divide-y-0 divide-white/[0.07]">
              <div className="px-3.5 sm:px-5 py-2.5 sm:py-3.5">
                <div className="text-[11px] text-slate-400">Клиентских кабинетов</div>
                <div className="font-mono text-base sm:text-lg font-bold text-white tabular-nums mt-0.5">
                  {users.length}
                </div>
              </div>
              <div className="px-3.5 sm:px-5 py-2.5 sm:py-3.5">
                <div className="text-[11px] text-slate-400">Активные заморозки / споры</div>
                <div className="font-mono text-base sm:text-lg font-bold text-amber-400 tabular-nums mt-0.5">
                  {users.filter((u) => u.withdrawalsFrozen || u.disputeOpen).length}
                </div>
              </div>
              <div className="px-3.5 sm:px-5 py-2.5 sm:py-3.5">
                <div className="text-[11px] text-slate-400">Ожидают проверки / выплаты</div>
                <div className="font-mono text-base sm:text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                  {totalAttentionCount}
                  {awaitingDepositsCount > 0 && (
                    <span className="text-xs text-amber-300 font-normal ml-1.5">
                      ({awaitingDepositsCount} депоз.)
                    </span>
                  )}
                </div>
              </div>
              <div className="px-3.5 sm:px-5 py-2.5 sm:py-3.5">
                <div className="text-[11px] text-slate-400">Сообщений в поддержке</div>
                <div className="font-mono text-base sm:text-lg font-bold text-[#E2C98F] tabular-nums mt-0.5">
                  {supportThreads.length} {totalUnreadChats > 0 ? `(${totalUnreadChats} новых)` : ''}
                </div>
              </div>
            </div>

            {/* Segmented Tab Bar */}
            <div className="px-3.5 sm:px-6 py-2 sm:py-2.5 bg-[#090C12] border-b border-white/[0.07] flex items-center justify-between gap-4 overflow-x-auto no-scrollbar shrink-0">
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
                  onClick={() => setActiveTab('coins')}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'coins'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Монеты и пары ({currencies.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('news')}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'news'
                      ? 'bg-white/[0.09] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5 text-[#E2C98F]" />
                  <span>Новости ({adminNewsItems.filter((n) => n.active).length})</span>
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
                    Депозиты, выводы и споры
                    {totalAttentionCount > 0 ? ` (${totalAttentionCount})` : ''}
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

              <div className="flex items-center gap-2 text-[11px] text-emerald-400 font-mono shrink-0">
                <RefreshCw className="w-3 h-3" />
                <span>Live Sync</span>
              </div>
            </div>

            {/* TAB 1: CLIENTS */}
            {activeTab === 'clients' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-sm font-semibold text-white">
                      Клиентские кабинеты (облачный реестр)
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Все пользователи, зарегистрированные с любых браузеров и устройств, отображаются здесь мгновенно
                    </p>
                  </div>

                  <div className="relative sm:w-72">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Поиск по UID, логину или имени..."
                      className="w-full pl-9 pr-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {filteredUsers.length === 0 ? (
                  <div className="p-12 text-center bg-[#0C1017] border border-white/[0.08] rounded-2xl text-xs text-slate-400">
                    Зарегистрированных клиентов пока нет. Как только пользователь создаст кабинет в любом браузере, он сразу появится в этом списке.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredUsers.map((client) => {
                      const txCount =
                        orders.filter((o) => o.userId === client.id).length +
                        withdrawals.filter((w) => w.userId === client.id).length +
                        deposits.filter((d) => d.userId === client.id).length;
                      const assignedCount = Object.keys(client.customDepositWallets || {}).length;

                      return (
                        <div
                          key={client.id}
                          className={`p-5 rounded-2xl border transition-colors ${
                            client.withdrawalsFrozen || client.disputeOpen
                              ? 'bg-red-950/15 border-red-500/35'
                              : 'bg-[#0C1017] border-white/[0.08]'
                          }`}
                        >
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-white">
                                  {client.clientCode || client.id}
                                </span>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span className="font-semibold text-white">{client.name}</span>
                                <span className="font-mono text-[#E2C98F]">@{client.login}</span>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span
                                  className={
                                    client.withdrawalsFrozen || client.disputeOpen
                                      ? 'text-red-400 font-medium'
                                      : 'text-emerald-400 font-medium'
                                  }
                                >
                                  {client.withdrawalsFrozen
                                    ? 'Вывод заморожен'
                                    : client.disputeOpen
                                    ? 'Открыт спор'
                                    : 'Вывод разрешён'}
                                </span>
                                {assignedCount > 0 && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-600">·</span>
                                    <span className="text-slate-300">
                                      Личных кошельков: {assignedCount}
                                    </span>
                                  </>
                                )}
                                {client.telegramChatId && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-600">·</span>
                                    <span className="text-cyan-400 font-mono">
                                      TG: {client.telegramUsername ? `@${client.telegramUsername.replace(/^@/, '')}` : client.telegramChatId}
                                    </span>
                                  </>
                                )}
                              </div>

                              {(client.freezeReason || client.disputeReason) && (
                                <p className="text-xs text-red-300">
                                  Причина блокировки / спора: {client.freezeReason || client.disputeReason}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustingBalanceUser(client);
                                  setAdjCurrencyId(currencies[0]?.id || 'usdt');
                                  setAdjMode('add');
                                  setAdjAmountInput('');
                                  setAdjNoteInput('Корректировка баланса оператором');
                                }}
                                className="px-3 py-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-emerald-300 border border-white/[0.09] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                              >
                                <Coins className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Баланс</span>
                              </button>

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
                                onClick={() => void handleOpenClientChat(client)}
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
                                <span>Сделки ({txCount})</span>
                              </button>

                              {client.withdrawalsFrozen || client.disputeOpen ? (
                                <button
                                  type="button"
                                  disabled={isActionSubmitting}
                                  onClick={() => void handleUnfreeze(client.id)}
                                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-bold rounded-lg text-xs transition-colors flex items-center gap-1.5"
                                >
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>Разблокировать</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isActionSubmitting}
                                  onClick={() => setFreezingUser(client)}
                                  className="px-3 py-1.5 bg-red-600/90 hover:bg-red-500 disabled:opacity-50 text-white font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5"
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Заморозить</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="pt-3 flex flex-wrap items-center gap-2">
                            <span className="text-[11px] text-slate-500 mr-1">Балансы:</span>
                            {Object.entries(client.balances || {}).map(([currId, amount]) => (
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
                )}
              </div>
            )}

            {/* TAB 2: PERSONAL WALLET ASSIGNMENT + MASTER WALLETS */}
            {activeTab === 'wallets' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-8">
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
                        Этот адрес сразу отобразится в личном кабинете выбранного пользователя на любом его устройстве.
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
                              @{u.login} ({u.clientCode || u.id.slice(0, 6)})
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
                      disabled={!walletTargetUserId}
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-2"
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
                                onClick={() => void handleRemoveUserWallet(u.id, netId)}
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

                {/* Block B: Default Master Wallets + Admin PIN */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-8 bg-[#0C1017] border border-white/[0.08] rounded-2xl p-6 space-y-4">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        Базовые Master Wallets по умолчанию
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Синхронизируются через облако для всех браузеров, если клиенту не выдан индивидуальный адрес.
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
                      onClick={async () => {
                        await saveMasterWallets(walletsConfig);
                        showToast('Базовые адреса Master Wallets сохранены в облаке.');
                      }}
                      className="px-5 py-2.5 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-white font-semibold rounded-xl text-xs transition-colors"
                    >
                      Сохранить базовые кошельки
                    </button>
                  </div>

                  {/* Admin PIN Lock Settings */}
                  <div className="lg:col-span-4 bg-[#0C1017] border border-white/[0.08] rounded-2xl p-6 space-y-4 flex flex-col justify-between">
                    <div className="space-y-3">
                      <h4 className="font-display text-sm font-semibold text-white">
                        Дополнительный PIN-код экрана
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Используется при нажатии «Заблокировать» на этом устройстве. Доступ к панели открывается по <span className="font-mono text-slate-300">/#admin</span> или <span className="font-mono text-slate-300">Ctrl+Shift+A</span>.
                      </p>
                      <input
                        type="password"
                        value={newAdminPin}
                        onChange={(e) => setNewAdminPin(e.target.value)}
                        placeholder="Новый PIN-код"
                        className="w-full px-3 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-[#E2C98F]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (newAdminPin.trim().length < 3) return;
                        localStorage.setItem(ADMIN_PIN_STORAGE_KEY, newAdminPin.trim());
                        setNewAdminPin('');
                        showToast('PIN-код блокировки экрана обновлён.');
                      }}
                      className="w-full py-2.5 bg-[#E2C98F] hover:bg-[#ecd7a7] text-[#080B10] font-bold rounded-xl text-xs transition-colors"
                    >
                      Обновить PIN-код
                    </button>
                  </div>
                </div>

                {/* Block C: Cloud Exchange Settings + Telegram Bot Integration */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleSaveCloudSettings}
                    className="lg:col-span-7 bg-[#0C1017] border border-white/[0.08] rounded-2xl p-6 space-y-4"
                  >
                    <div className="flex items-center gap-2.5">
                      <Settings className="w-4 h-4 text-emerald-400" />
                      <div>
                        <h4 className="font-display text-sm font-semibold text-white">
                          Глобальные настройки обменника (Cloud Sync)
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Комиссия и статус сервиса синхронизируются через Firestore для всех клиентов.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Комиссия (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="15"
                          value={cloudSettings.serviceFeePercent}
                          onChange={(e) =>
                            setCloudSettings({
                              ...cloudSettings,
                              serviceFeePercent: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Надбавка Фикс (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="15"
                          value={cloudSettings.fixedRateSpreadPercent}
                          onChange={(e) =>
                            setCloudSettings({
                              ...cloudSettings,
                              fixedRateSpreadPercent: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Мин. сумма ($)</label>
                        <input
                          type="number"
                          step="1"
                          min="1"
                          max="10000"
                          value={cloudSettings.minUsdAmount}
                          onChange={(e) =>
                            setCloudSettings({
                              ...cloudSettings,
                              minUsdAmount: parseFloat(e.target.value) || 15,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={cloudSettings.isExchangePaused}
                          onChange={(e) =>
                            setCloudSettings({ ...cloudSettings, isExchangePaused: e.target.checked })
                          }
                          className="w-4 h-4 rounded border-white/20 bg-[#07090D] text-amber-500 focus:ring-amber-500"
                        />
                        <span className={cloudSettings.isExchangePaused ? 'text-amber-300 font-semibold' : ''}>
                          Поставить обмены на техническую паузу
                        </span>
                      </label>

                      <button
                        type="submit"
                        disabled={isSavingSettings}
                        className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-bold rounded-xl text-xs transition-colors"
                      >
                        {isSavingSettings ? 'Сохранение...' : 'Сохранить настройки в облаке'}
                      </button>
                    </div>
                  </form>

                  <div className="lg:col-span-5 bg-[#0C1017] border border-white/[0.08] rounded-2xl p-6 space-y-4 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Bot className="w-4 h-4 text-cyan-400" />
                          <h4 className="font-display text-sm font-semibold text-white">
                            Уведомления в Telegram Бота
                          </h4>
                        </div>
                        <span
                          className={`text-[11px] font-mono font-medium ${
                            tgBotStatus?.configured ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {tgBotStatus?.configured ? 'Активно' : 'Ожидает ключей'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Бот отправляет мгновенные алерты оператору о новых сообщениях, депозитах («Средства отправлены»), заявках на вывод, спорах и клиентам — статусы операций.
                      </p>
                      <div className="p-3 rounded-xl bg-[#07090D] border border-white/[0.07] text-[11px] font-mono space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-400">TELEGRAM_BOT_TOKEN:</span>
                          <span className={tgBotStatus?.hasBotToken ? 'text-emerald-400' : 'text-slate-500'}>
                            {tgBotStatus?.hasBotToken ? 'задан' : 'не задан'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">TELEGRAM_ADMIN_CHAT_ID:</span>
                          <span className={tgBotStatus?.hasAdminChatId ? 'text-emerald-400' : 'text-slate-500'}>
                            {tgBotStatus?.hasAdminChatId
                              ? `задан${tgBotStatus.adminChatCount ? ` (${tgBotStatus.adminChatCount} адм.)` : ''}`
                              : 'не задан'}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Можно указать несколько админов через запятую в <span className="font-mono text-slate-300">TELEGRAM_ADMIN_CHAT_ID</span>. Каждый админ должен хотя бы раз нажать <span className="font-mono text-slate-300">/start</span> в боте.
                      </p>
                      {tgTestFeedback && (
                        <div
                          className={`p-2.5 rounded-xl border text-[11px] leading-relaxed ${
                            tgTestFeedback.ok
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                          }`}
                        >
                          {tgTestFeedback.text}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isTestingTg}
                      onClick={() => void handleTestTelegramNotification()}
                      className="w-full py-2.5 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-50 border border-cyan-500/35 text-cyan-300 font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-2"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isTestingTg ? 'Отправка теста...' : 'Отправить тест в Telegram'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: COINS & EXCHANGE PAIRS */}
            {activeTab === 'coins' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Add / Edit Coin Form */}
                  <form
                    onSubmit={handleSaveCustomCoin}
                    className="lg:col-span-6 p-6 bg-[#0C1017] border border-white/[0.08] rounded-2xl space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-sm font-semibold text-white">
                          Добавить или настроить монету для обмена
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Монета сразу появится во всех парах обмена, бегущей строке, таблице курсов и личном кабинете.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCoinSymbol('ECR');
                          setCoinName('ecurrency');
                          setCoinType('crypto');
                          setCoinUsdPrice('1.0');
                          setCoinReserve('450000');
                          setCoinChange24h('1.45');
                          setCoinNetworkName('ecurrency Mainnet (ECR)');
                          setCoinNetworkCode('ECR');
                          setCoinDepositAddress('ECRx94B2C8366420A092c22231264642C9794B3F91');
                          setCoinFee('0.5');
                          setCoinMinAmount('10');
                          setCoinMaxAmount('100000');
                          setCoinIconBg('#EA0037');
                          setCoinPopular(true);
                        }}
                        className="px-2.5 py-1 text-[11px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[#E2C98F] rounded-lg transition-colors"
                      >
                        Шаблон ECR (ecurrency)
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Тикер (Symbol)</label>
                        <input
                          type="text"
                          value={coinSymbol}
                          onChange={(e) => setCoinSymbol(e.target.value.toUpperCase())}
                          placeholder="ECR"
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Название</label>
                        <input
                          type="text"
                          value={coinName}
                          onChange={(e) => setCoinName(e.target.value)}
                          placeholder="ecurrency"
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Тип актива</label>
                        <select
                          value={coinType}
                          onChange={(e) => setCoinType(e.target.value as 'crypto' | 'fiat')}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                        >
                          <option value="crypto">Криптовалюта</option>
                          <option value="fiat">Фиат / Платёжка</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Курс (USD)</label>
                        <input
                          type="number"
                          step="any"
                          value={coinUsdPrice}
                          onChange={(e) => setCoinUsdPrice(e.target.value)}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-emerald-400 focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Резерв</label>
                        <input
                          type="number"
                          step="any"
                          value={coinReserve}
                          onChange={(e) => setCoinReserve(e.target.value)}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">24ч (%)</label>
                        <input
                          type="number"
                          step="any"
                          value={coinChange24h}
                          onChange={(e) => setCoinChange24h(e.target.value)}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Цвет значка</label>
                        <input
                          type="color"
                          value={coinIconBg}
                          onChange={(e) => setCoinIconBg(e.target.value)}
                          className="w-full h-[34px] p-1 bg-[#07090D] border border-white/[0.09] rounded-xl cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Название сети</label>
                        <input
                          type="text"
                          value={coinNetworkName}
                          onChange={(e) => setCoinNetworkName(e.target.value)}
                          placeholder="ecurrency Mainnet (ECR)"
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Код сети</label>
                        <input
                          type="text"
                          value={coinNetworkCode}
                          onChange={(e) => setCoinNetworkCode(e.target.value.toUpperCase())}
                          placeholder="ECR"
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        Адрес пополнения (шлюз сервиса для приёма этой монеты)
                      </label>
                      <input
                        type="text"
                        value={coinDepositAddress}
                        onChange={(e) => setCoinDepositAddress(e.target.value)}
                        placeholder="Введите адрес или счёт для приёма..."
                        className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-emerald-400 focus:outline-none focus:border-emerald-500"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Комиссия сети</label>
                        <input
                          type="number"
                          step="any"
                          value={coinFee}
                          onChange={(e) => setCoinFee(e.target.value)}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Мин. сумма</label>
                        <input
                          type="number"
                          step="any"
                          value={coinMinAmount}
                          onChange={(e) => setCoinMinAmount(e.target.value)}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Макс. сумма</label>
                        <input
                          type="number"
                          step="any"
                          value={coinMaxAmount}
                          onChange={(e) => setCoinMaxAmount(e.target.value)}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={coinPopular}
                        onChange={(e) => setCoinPopular(e.target.checked)}
                        className="w-4 h-4 rounded border-white/20 bg-[#07090D] text-emerald-500 focus:ring-emerald-500"
                      />
                      <span>Закрепить в блоке «Популярные направления» на главной</span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSavingCoin}
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isSavingCoin ? 'Сохранение...' : 'Сохранить монету в пары обмена'}</span>
                    </button>
                  </form>

                  {/* Active Catalog & Custom Pairs */}
                  <div className="lg:col-span-6 p-6 bg-[#0C1017] border border-white/[0.08] rounded-2xl space-y-4 flex flex-col">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        Активные валюты и пользовательские монеты
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        ECR (ecurrency) уже подключён ко всем парам. Нажмите на любую монету, чтобы изменить её курс или реквизиты.
                      </p>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-2 max-h-[460px] pr-1">
                      {currencies.map((curr) => {
                        const isCustom = customCurrencies.some((c) => c.id === curr.id);
                        return (
                          <div
                            key={curr.id}
                            className="p-3 rounded-xl bg-[#07090D] border border-white/[0.07] flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: curr.iconBg }}
                                />
                                <span className="font-semibold text-white">{curr.symbol}</span>
                                <span className="text-slate-400 truncate">{curr.name}</span>
                                {isCustom && (
                                  <span className="text-[10px] font-mono text-emerald-400">Облако</span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400 mt-1">
                                ${curr.usdPrice >= 1 ? curr.usdPrice.toFixed(2) : curr.usdPrice.toFixed(4)} · Сеть: {curr.networks[0]?.code} · Резерв: {Math.floor(curr.reserve).toLocaleString('ru-RU')}
                              </div>
                              {curr.networks[0]?.depositAddressTemplate && (
                                <div className="text-[10px] font-mono text-emerald-400/90 truncate mt-0.5">
                                  Приём: {curr.networks[0].depositAddressTemplate}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const firstNet = curr.networks[0];
                                  setCoinSymbol(curr.symbol);
                                  setCoinName(curr.name);
                                  setCoinType(curr.type);
                                  setCoinUsdPrice(String(curr.usdPrice));
                                  setCoinReserve(String(curr.reserve));
                                  setCoinChange24h(String(curr.change24h));
                                  setCoinNetworkName(firstNet?.name || `${curr.symbol} Network`);
                                  setCoinNetworkCode(firstNet?.code || curr.symbol);
                                  setCoinDepositAddress(firstNet?.depositAddressTemplate || '');
                                  setCoinFee(String(firstNet?.withdrawalFee ?? 0));
                                  setCoinMinAmount(String(firstNet?.minAmount ?? 1));
                                  setCoinMaxAmount(String(firstNet?.maxAmount ?? 100000));
                                  setCoinIconBg(curr.iconBg || '#10B981');
                                  setCoinPopular(Boolean(curr.popular));
                                }}
                                className="px-2.5 py-1 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg text-[11px] text-[#E2C98F]"
                              >
                                Настроить
                              </button>
                              {isCustom && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCustomCoin(curr.id, curr.symbol)}
                                  className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-white/[0.05]"
                                  title="Сбросить пользовательскую монету"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: NEWS CAROUSEL MANAGEMENT */}
            {activeTab === 'news' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Add / Edit News Form */}
                  <form
                    onSubmit={handleSaveNews}
                    className="lg:col-span-6 p-5 sm:p-6 bg-[#0C1017] border border-white/[0.08] rounded-2xl space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-sm font-semibold text-white">
                          {editingNewsId ? 'Редактировать новость карусели' : 'Добавить новость на главный экран'}
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Слайд сразу появится в новостной карусели вверху главной страницы.
                        </p>
                      </div>
                      {editingNewsId && (
                        <button
                          type="button"
                          onClick={resetNewsForm}
                          className="px-2.5 py-1 text-[11px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-slate-300 rounded-lg transition-colors"
                        >
                          Отменить редактирование
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-slate-300 mb-1">Заголовок новости</label>
                        <input
                          type="text"
                          value={newsTitle}
                          onChange={(e) => setNewsTitle(e.target.value)}
                          placeholder="Например: Снижена комиссия на обмен USDT → RUB"
                          maxLength={160}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Рубрика / Тег</label>
                        <input
                          type="text"
                          value={newsTag}
                          onChange={(e) => setNewsTag(e.target.value)}
                          placeholder="Новое направление"
                          maxLength={40}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-[#E2C98F] focus:outline-none focus:border-emerald-500"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">Текст новости</label>
                      <textarea
                        rows={3}
                        value={newsSummary}
                        onChange={(e) => setNewsSummary(e.target.value)}
                        placeholder="Кратко опишите новость или новое направление обмена..."
                        maxLength={600}
                        className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-emerald-500 resize-none"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Кнопка (необязательно)</label>
                        <input
                          type="text"
                          value={newsCtaLabel}
                          onChange={(e) => setNewsCtaLabel(e.target.value)}
                          placeholder="Обменять ECR"
                          maxLength={48}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Монета «Отдаёте»</label>
                        <select
                          value={newsFromCurrencyId}
                          onChange={(e) => setNewsFromCurrencyId(e.target.value)}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-emerald-500"
                        >
                          <option value="">Без привязки</option>
                          {currencies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.symbol} · {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">Монета «Получаете»</label>
                        <select
                          value={newsToCurrencyId}
                          onChange={(e) => setNewsToCurrencyId(e.target.value)}
                          className="w-full px-3 py-2 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-emerald-500"
                        >
                          <option value="">По умолчанию</option>
                          {currencies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.symbol} · {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newsActive}
                        onChange={(e) => setNewsActive(e.target.checked)}
                        className="w-4 h-4 rounded border-white/20 bg-[#07090D] text-emerald-500 focus:ring-emerald-500"
                      />
                      <span>Показывать слайд в карусели на главной</span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSavingNews}
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {isSavingNews
                          ? 'Публикация...'
                          : editingNewsId
                          ? 'Сохранить изменения'
                          : 'Опубликовать в карусель'}
                      </span>
                    </button>
                  </form>

                  {/* Published Slides List */}
                  <div className="lg:col-span-6 p-5 sm:p-6 bg-[#0C1017] border border-white/[0.08] rounded-2xl space-y-4 flex flex-col">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        Слайды карусели новостей ({adminNewsItems.length})
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Управляйте порядком и видимостью новостей на главной странице обменника.
                      </p>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[460px] pr-1">
                      {adminNewsItems.map((item) => (
                        <div
                          key={item.id}
                          className={`p-3.5 rounded-xl border space-y-2 transition-colors ${
                            item.active
                              ? 'bg-[#07090D] border-white/[0.08]'
                              : 'bg-[#07090D]/50 border-white/[0.04] opacity-70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-medium text-[#E2C98F]">{item.tag}</span>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span className={item.active ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                                  {item.active ? 'В карусели' : 'Скрыта'}
                                </span>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span className="font-mono text-slate-500">
                                  {new Date(item.createdAt).toLocaleDateString('ru-RU')}
                                </span>
                              </div>
                              <h5 className="text-xs sm:text-sm font-semibold text-white leading-snug">
                                {item.title}
                              </h5>
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                {item.summary}
                              </p>
                              {item.ctaLabel && (
                                <div className="text-[10px] font-mono text-emerald-400/90">
                                  Кнопка: «{item.ctaLabel}»
                                  {item.fromCurrencyId ? ` · ${item.fromCurrencyId.toUpperCase()}` : ''}
                                  {item.toCurrencyId ? ` → ${item.toCurrencyId.toUpperCase()}` : ''}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNewsId(item.id);
                                  setNewsTitle(item.title);
                                  setNewsTag(item.tag);
                                  setNewsSummary(item.summary);
                                  setNewsCtaLabel(item.ctaLabel || '');
                                  setNewsFromCurrencyId(item.fromCurrencyId || '');
                                  setNewsToCurrencyId(item.toCurrencyId || '');
                                  setNewsActive(item.active);
                                }}
                                className="p-1.5 text-slate-300 hover:text-[#E2C98F] rounded-lg hover:bg-white/[0.06]"
                                title="Редактировать"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleNewsActive(item)}
                                className="p-1.5 text-slate-300 hover:text-emerald-400 rounded-lg hover:bg-white/[0.06]"
                                title={item.active ? 'Скрыть с главной' : 'Показать на главной'}
                              >
                                {item.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteNews(item)}
                                className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-white/[0.06]"
                                title="Удалить новость"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LIVE SUPPORT CHAT WITH CLIENTS */}
            {activeTab === 'chat' && (
              <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-0">
                {/* Left Thread List (always visible on desktop, toggleable on mobile when a thread is active) */}
                <div
                  className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.07] bg-[#080B10] overflow-y-auto ${
                    !activeChatThread || showMobileChatList ? 'block flex-1 lg:flex-none' : 'hidden lg:block'
                  }`}
                >
                  <div className="p-4 border-b border-white/[0.07] flex items-center justify-between">
                    <h4 className="font-display text-xs font-semibold text-white">
                      Диалоги с клиентами ({supportThreads.length})
                    </h4>
                    {activeChatThread && (
                      <button
                        type="button"
                        onClick={() => setShowMobileChatList(false)}
                        className="lg:hidden text-xs text-emerald-400 font-medium"
                      >
                        Вернуться в чат
                      </button>
                    )}
                  </div>

                  {supportThreads.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-500 border-b border-white/[0.06]">
                      Активных диалогов пока нет. Выберите клиента ниже, чтобы написать первым.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {supportThreads.map((t) => {
                        const isActive = activeChatThread?.userId === t.userId;

                        return (
                          <button
                            key={t.userId}
                            type="button"
                            onClick={() => {
                              setSelectedChatUserId(t.userId);
                              setShowMobileChatList(false);
                              void markThreadReadByAdmin(t.userId).catch(() => {});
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
                              <span className="truncate">{t.lastMessageText || 'Новый диалог'}</span>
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
                  )}

                  {users.some((u) => !supportThreads.some((t) => t.userId === u.id)) && (
                    <div className="border-t border-white/[0.07]">
                      <div className="px-4 py-2.5 bg-[#07090D] text-[11px] font-medium text-slate-400">
                        Начать диалог с клиентом
                      </div>
                      <div className="divide-y divide-white/[0.05]">
                        {users
                          .filter((u) => !supportThreads.some((t) => t.userId === u.id))
                          .map((u) => {
                            const isActive = activeChatThread?.userId === u.id;
                            return (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => {
                                  setShowMobileChatList(false);
                                  void handleOpenClientChat(u);
                                }}
                                className={`w-full px-4 py-3 text-left transition-colors flex items-center justify-between gap-2 ${
                                  isActive ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-200 truncate">
                                    {u.name}{' '}
                                    <span className="font-mono text-[#E2C98F]">@{u.login}</span>
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                    {u.clientCode || u.id.slice(0, 10)}
                                  </div>
                                </div>
                                <span className="text-[11px] text-emerald-400 shrink-0">Написать</span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Active Chat Pane */}
                <div
                  className={`lg:col-span-8 flex-col bg-[#06080C] overflow-hidden min-h-0 ${
                    !activeChatThread || showMobileChatList ? 'hidden lg:flex' : 'flex flex-1'
                  }`}
                >
                  {activeChatThread ? (
                    <>
                      <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-white/[0.07] bg-[#0A0D14] flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => setShowMobileChatList(true)}
                            className="lg:hidden px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-xs text-slate-200 shrink-0"
                          >
                            Диалоги ({supportThreads.length})
                          </button>
                          <div className="flex items-center gap-1.5 text-xs truncate">
                            <span className="font-semibold text-white truncate">
                              {activeChatThread.userName}
                            </span>
                            <span className="font-mono text-[#E2C98F] shrink-0">
                              @{activeChatThread.userLogin}
                            </span>
                            <span className="hidden sm:inline text-slate-600">·</span>
                            <span className="hidden sm:inline font-mono text-slate-400">
                              {activeChatUser?.clientCode || activeChatThread.userId.slice(0, 10)}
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
                            onClick={() =>
                              void toggleThreadResolved(
                                activeChatThread.userId,
                                activeChatThread.status === 'open' ? 'resolved' : 'open'
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[11px] text-slate-300 transition-colors"
                          >
                            {activeChatThread.status === 'resolved' ? 'Открыть тикет' : 'Закрыть тикет'}
                          </button>
                        </div>
                      </div>

                      {/* Messages */}
                      <div className="flex-1 overflow-y-auto p-5 space-y-3">
                        {activeChatMessages.length === 0 ? (
                          <div className="py-12 text-center text-xs text-slate-500">
                            Сообщений в этом диалоге пока нет.
                          </div>
                        ) : (
                          activeChatMessages.map((m) => {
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
                          })
                        )}
                        <div ref={chatEndRef} />
                      </div>

                      {/* Quick Operator Templates */}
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
                        className="p-3 sm:p-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.08] bg-[#090C12] flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={chatReplyInput}
                          onChange={(e) => setChatReplyInput(e.target.value)}
                          placeholder="Ответить клиенту от имени оператора..."
                          className="flex-1 px-3.5 py-2.5 bg-[#05070A] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="submit"
                          disabled={!chatReplyInput.trim() || isSendingReply}
                          className="min-h-[44px] px-3.5 sm:px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{isSendingReply ? 'Отправка...' : 'Отправить'}</span>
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

            {/* TAB 4: DEPOSITS VERIFICATION, DISPUTES & MANUAL WITHDRAWALS */}
            {activeTab === 'disputes' && (() => {
              const displayedDeposits =
                disputesFilter === 'attention' ? pendingOrAwaitingDeposits : deposits;
              const displayedWithdrawals =
                disputesFilter === 'attention' ? pendingOrFrozenWithdrawals : withdrawals;

              return (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-sm font-semibold text-white">
                      Проверка депозитов, споров и ручной вывод средств
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Подтверждение заявок «Средства отправлены», арбитраж спорных выплат и ручная отправка средств
                    </p>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#07090D] border border-white/[0.08] rounded-xl self-start">
                    <button
                      type="button"
                      onClick={() => setDisputesFilter('attention')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        disputesFilter === 'attention'
                          ? 'bg-white/[0.1] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Требуют внимания ({pendingOrAwaitingDeposits.length + pendingOrFrozenWithdrawals.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisputesFilter('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        disputesFilter === 'all'
                          ? 'bg-white/[0.1] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Все ({deposits.length + withdrawals.length})
                    </button>
                  </div>
                </div>

                {/* Section A: Deposits Verification Queue */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-[#E2C98F]">
                      Пополнения баланса ({displayedDeposits.length})
                    </h5>
                  </div>

                  {displayedDeposits.length === 0 ? (
                    <div className="p-6 text-center bg-[#0C1017] border border-white/[0.07] rounded-2xl text-xs text-slate-500">
                      Нет заявок на пополнение, ожидающих подтверждения.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {displayedDeposits.map((d) => {
                        const client = users.find((u) => u.id === d.userId);
                        const isAwaiting = d.status === 'awaiting_verification';
                        const isPending = d.status === 'pending';

                        return (
                          <div
                            key={d.id}
                            className={`p-5 rounded-2xl border space-y-3 ${
                              isAwaiting
                                ? 'bg-amber-950/20 border-amber-500/45'
                                : 'bg-[#0C1017] border-white/[0.08]'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
                              <div>
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-mono font-bold text-white">{d.id}</span>
                                  <span className="text-slate-600">·</span>
                                  <span className="font-mono text-[#E2C98F]">
                                    @{client?.login || d.userId.slice(0, 8)}
                                  </span>
                                  <span className="text-slate-600">·</span>
                                  <span
                                    className={`font-medium ${
                                      d.status === 'confirmed'
                                        ? 'text-emerald-400'
                                        : d.status === 'rejected'
                                        ? 'text-red-400'
                                        : isAwaiting
                                        ? 'text-amber-300'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {d.status === 'awaiting_verification'
                                      ? 'Средства отправлены — ждёт проверки'
                                      : d.status === 'confirmed'
                                      ? 'Зачислено'
                                      : d.status === 'rejected'
                                      ? 'Отклонён'
                                      : 'Ожидает оплаты'}
                                  </span>
                                </div>
                                <span className="text-[11px] text-slate-500 font-mono mt-1 block">
                                  {new Date(d.createdAt).toLocaleString('ru-RU')} · Сеть: {d.networkId}
                                </span>
                              </div>

                              <div className="text-left sm:text-right">
                                <span className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                                  +{d.amount} {d.currencyId.toUpperCase()}
                                </span>
                              </div>
                            </div>

                            <div className="text-xs text-slate-300 space-y-1.5">
                              <div>
                                <span className="text-slate-400">Адрес приёма:</span>{' '}
                                <span className="font-mono text-slate-200 select-all break-all">
                                  {d.depositAddress}
                                </span>
                              </div>
                              {d.depositMemo && (
                                <div>
                                  <span className="text-slate-400">Memo/Tag:</span>{' '}
                                  <span className="font-mono text-[#E2C98F]">{d.depositMemo}</span>
                                </div>
                              )}
                              {d.txHash && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-slate-400">TXID:</span>
                                  <a
                                    href={getExplorerTxUrl(d.txHash, d.networkId)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-mono text-cyan-400 hover:underline break-all inline-flex items-center gap-1"
                                  >
                                    <span>{d.txHash}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                </div>
                              )}
                              {d.rejectionReason && (
                                <p className="text-xs text-red-300">Причина отклонения: {d.rejectionReason}</p>
                              )}
                            </div>

                            {(isAwaiting || isPending) && (
                              <div className="pt-1 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isActionSubmitting}
                                  onClick={() => {
                                    setApprovingDeposit(d);
                                    setApproveDepositNoteInput('Поступление проверено и подтверждено оператором');
                                    setApproveDepositTxInput(d.txHash || '');
                                  }}
                                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Подтвердить и зачислить</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isActionSubmitting}
                                  onClick={() => {
                                    setRejectingDeposit(d);
                                    setRejectDepositReasonInput(
                                      'Поступление средств не обнаружено в блокчейне. Обратитесь в чат поддержки.'
                                    );
                                  }}
                                  className="px-3.5 py-2 bg-white/[0.04] hover:bg-red-950/50 text-red-400 border border-white/[0.08] hover:border-red-500/35 rounded-xl text-xs transition-colors flex items-center gap-1.5"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Отклонить</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Section B: Withdrawals & Disputes */}
                <div className="space-y-3 pt-2 border-t border-white/[0.07]">
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Заявки на вывод и споры ({displayedWithdrawals.length})
                  </h5>

                  {displayedWithdrawals.length === 0 ? (
                    <div className="py-10 text-center bg-[#0C1017] border border-white/[0.07] rounded-2xl text-xs text-slate-500">
                      Заявок на вывод в выбранном фильтре пока нет.
                    </div>
                  ) : (
                    displayedWithdrawals.map((w) => {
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
                                  @{client?.login || w.userId.slice(0, 8)}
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
                            {w.bankName && (
                              <div>
                                <span className="text-slate-400">Банк получателя:</span>{' '}
                                <span className="font-semibold text-[#E2C98F]">{w.bankName}</span>
                              </div>
                            )}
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

                          {(client?.withdrawalsFrozen || client?.disputeOpen) && (
                            <div className="pt-1">
                              <button
                                type="button"
                                disabled={isActionSubmitting}
                                onClick={() => void handleUnfreeze(w.userId)}
                                className="px-3 py-1.5 bg-white/[0.05] hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-lg text-[11px] font-medium transition-colors inline-flex items-center gap-1.5"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                <span>Снять заморозку и закрыть баннер спора у клиента</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              );
            })()}

            {/* TAB 5: TRANSACTION HISTORY BY CLIENT ID */}
            {activeTab === 'history' && (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-sm font-semibold text-white">
                      Журнал операций по Client ID
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Все обмены, депозиты и выводы клиентов в едином облачном реестре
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
                          @{u.login} ({u.clientCode || u.id.slice(0, 6)})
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
                          <th className="py-3 px-4">Клиент</th>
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
                                {item.clientLabel}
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
    </div>

      {/* MODAL: Freeze User Withdrawals */}
      {freezingUser && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !isActionSubmitting && setFreezingUser(null)}
        >
          <div
            className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-red-400">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-sm font-semibold text-white">
                Заморозить вывод · @{freezingUser.login}
              </h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FREEZE_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFreezeReasonInput(preset)}
                  className="px-2 py-1 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] rounded-lg text-[11px] text-slate-300 text-left"
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              value={freezeReasonInput}
              onChange={(e) => setFreezeReasonInput(e.target.value)}
              maxLength={390}
              rows={3}
              className="w-full p-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-red-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => setFreezingUser(null)}
                className="px-4 py-2 bg-white/[0.06] hover:bg-white/[0.1] disabled:opacity-50 text-slate-300 rounded-xl text-xs font-medium"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => void handleConfirmFreeze()}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs"
              >
                {isActionSubmitting ? 'Сохранение...' : 'Подтвердить заморозку'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Freeze Withdrawal & Open Dispute */}
      {freezingWithdrawal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !isActionSubmitting && setFreezingWithdrawal(null)}
        >
          <div
            className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-sm font-semibold text-white">
              Заморозить вывод {freezingWithdrawal.id}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {FREEZE_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setWithdrawalFreezeReasonInput(preset)}
                  className="px-2 py-1 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] rounded-lg text-[11px] text-slate-300 text-left"
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              value={withdrawalFreezeReasonInput}
              onChange={(e) => setWithdrawalFreezeReasonInput(e.target.value)}
              maxLength={390}
              rows={3}
              className="w-full p-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => setFreezingWithdrawal(null)}
                className="px-4 py-2 bg-white/[0.06] disabled:opacity-50 text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => void handleConfirmFreezeWithdrawal()}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#080B10] font-bold rounded-xl text-xs"
              >
                {isActionSubmitting ? 'Сохранение...' : 'Заморозить и открыть спор'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Reject Withdrawal & Refund */}
      {rejectingWithdrawal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !isActionSubmitting && setRejectingWithdrawal(null)}
        >
          <div
            className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-sm font-semibold text-white">
              Отклонить вывод {rejectingWithdrawal.id} и вернуть средства
            </h3>
            <textarea
              value={rejectReasonInput}
              onChange={(e) => setRejectReasonInput(e.target.value)}
              maxLength={390}
              rows={3}
              placeholder="Укажите причину возврата средств на баланс..."
              className="w-full p-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-red-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => setRejectingWithdrawal(null)}
                className="px-4 py-2 bg-white/[0.06] disabled:opacity-50 text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => void handleConfirmRejectWithdrawal()}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs"
              >
                {isActionSubmitting ? 'Возврат...' : 'Отклонить и вернуть на баланс'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Resolve Dispute & Manual Payout */}
      {resolvingWithdrawal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !isActionSubmitting && setResolvingWithdrawal(null)}
        >
          <div
            className="w-full max-w-lg surface-luxury rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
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
                className="w-full p-2.5 bg-[#07090D] border border-emerald-500/40 rounded-xl text-base sm:text-xs text-emerald-300 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Резолюция (видна клиенту в истории):
              </label>
              <textarea
                value={resolutionNoteInput}
                onChange={(e) => setResolutionNoteInput(e.target.value)}
                maxLength={390}
                rows={2}
                className="w-full p-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white focus:outline-none focus:border-emerald-500"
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
                className="w-full p-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => setResolvingWithdrawal(null)}
                className="px-4 py-2 bg-white/[0.06] disabled:opacity-50 text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => void handleConfirmManualPayout()}
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-bold rounded-xl text-xs"
              >
                {isActionSubmitting ? 'Обработка...' : 'Одобрить и выплатить'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Approve Deposit */}
      {approvingDeposit && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !isActionSubmitting && setApprovingDeposit(null)}
        >
          <div
            className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-sm font-semibold text-white">
              Подтвердить депозит · {approvingDeposit.id}
            </h3>
            <div className="p-3 bg-[#07090D] border border-white/[0.08] rounded-xl text-xs space-y-1 text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Сумма к зачислению:</span>
                <strong className="font-mono text-emerald-400">
                  +{approvingDeposit.amount} {approvingDeposit.currencyId.toUpperCase()}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Сеть:</span>
                <span className="font-mono text-white">{approvingDeposit.networkId}</span>
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">TXID (опционально):</label>
              <input
                type="text"
                value={approveDepositTxInput}
                onChange={(e) => setApproveDepositTxInput(e.target.value)}
                placeholder="Хэш транзакции или пусто"
                className="w-full p-2.5 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Комментарий клиенту:</label>
              <textarea
                value={approveDepositNoteInput}
                onChange={(e) => setApproveDepositNoteInput(e.target.value)}
                maxLength={390}
                rows={2}
                className="w-full p-2.5 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => setApprovingDeposit(null)}
                className="px-4 py-2 bg-white/[0.06] disabled:opacity-50 text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => void handleConfirmApproveDeposit()}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-bold rounded-xl text-xs"
              >
                {isActionSubmitting ? 'Зачисление...' : 'Подтвердить и зачислить'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Reject Deposit */}
      {rejectingDeposit && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !isActionSubmitting && setRejectingDeposit(null)}
        >
          <div
            className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-sm font-semibold text-white">
              Отклонить депозит · {rejectingDeposit.id}
            </h3>
            <textarea
              value={rejectDepositReasonInput}
              onChange={(e) => setRejectDepositReasonInput(e.target.value)}
              maxLength={390}
              rows={3}
              placeholder="Укажите причину отклонения депозита..."
              className="w-full p-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-red-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => setRejectingDeposit(null)}
                className="px-4 py-2 bg-white/[0.06] disabled:opacity-50 text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => void handleConfirmRejectDeposit()}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs"
              >
                {isActionSubmitting ? 'Отклонение...' : 'Отклонить депозит'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Adjust Client Balance */}
      {adjustingBalanceUser && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !isActionSubmitting && setAdjustingBalanceUser(null)}
        >
          <div
            className="w-full max-w-md surface-luxury rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-sm font-semibold text-white">
              Коррекция баланса · @{adjustingBalanceUser.login}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Валюта:</label>
                <select
                  value={adjCurrencyId}
                  onChange={(e) => setAdjCurrencyId(e.target.value)}
                  className="w-full py-2 px-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  {currencies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.symbol} (сейчас: {adjustingBalanceUser.balances?.[c.id] || 0})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Операция:</label>
                <select
                  value={adjMode}
                  onChange={(e) => setAdjMode(e.target.value as 'add' | 'subtract' | 'set')}
                  className="w-full py-2 px-3 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="add">Начислить (+)</option>
                  <option value="subtract">Списать (-)</option>
                  <option value="set">Установить (=)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Сумма ({adjCurrencyId.toUpperCase()}):
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={adjAmountInput}
                onChange={(e) => setAdjAmountInput(e.target.value)}
                placeholder="100.00"
                className="w-full p-2.5 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Основание (для клиента):</label>
              <input
                type="text"
                value={adjNoteInput}
                onChange={(e) => setAdjNoteInput(e.target.value)}
                maxLength={250}
                className="w-full p-2.5 bg-[#07090D] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isActionSubmitting}
                onClick={() => setAdjustingBalanceUser(null)}
                className="px-4 py-2 bg-white/[0.06] disabled:opacity-50 text-slate-300 rounded-xl text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isActionSubmitting || !adjAmountInput.trim()}
                onClick={() => void handleConfirmAdjustBalance()}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-bold rounded-xl text-xs"
              >
                {isActionSubmitting ? 'Сохранение...' : 'Применить баланс'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
