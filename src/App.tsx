import React, { useState, useEffect, useCallback, useRef } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  ArrowRight,
  TrendingUp,
  Headphones,
  ShieldCheck,
} from 'lucide-react';
import { CurrencyIcon } from './components/CurrencyIcon';
import { MiniSparkline } from './components/MiniSparkline';
import { INITIAL_CURRENCIES } from './data/currencies';
import { Currency, ExchangeOrder } from './types/crypto';
import { fetchLiveRates } from './services/ratesService';
import {
  getExchangeSettings,
  saveOrder,
  subscribeExchangeSettings,
  ExchangeSettings,
} from './services/orderStorage';
import { subscribeMasterWallets } from './services/blockchainService';
import { notifyTelegramAdmin } from './services/telegramNotifyService';
import {
  CustomCurrencyRecord,
  subscribeCustomCurrencies,
  mergeCurrenciesWithCustom,
} from './services/currencyService';
import {
  NewsItem,
  subscribeNewsItems,
  mergeNewsWithDefaults,
} from './services/newsService';
import { Header } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AtmosphericBackdrop } from './components/AtmosphericBackdrop';
import { NewsCarousel } from './components/NewsCarousel';
import { ExchangeWidget } from './components/ExchangeWidget';
import { OrderProcessingView } from './components/OrderProcessingView';
import { OrderLookupModal } from './components/OrderLookupModal';
import { MarketRatesTable } from './components/MarketRatesTable';
import { AmlChecker } from './components/AmlChecker';
import { ReservesView } from './components/ReservesView';
import { OperatorDeskModal } from './components/OperatorDeskModal';
import { FaqSection } from './components/FaqSection';
import { LiveSupportModal } from './components/LiveSupportModal';
import { Footer } from './components/Footer';
import { UserCabinet } from './components/UserCabinet';
import { CabinetAuthGate } from './components/CabinetAuthGate';
import { AdminPortal } from './components/AdminPortal';
import { UserProfile } from './types/user';
import { subscribeUserProfile, updateUserTelegramInfo } from './services/userService';
import { auth, testConnection } from './firebase';
import {
  initTelegramWebApp,
  syncTelegramBackButton,
  hapticFeedback,
  TelegramContextInfo,
} from './services/telegramWebApp';
import {
  initAudioUnlock,
  isSoundEnabled,
  setSoundEnabled,
  playSound,
} from './services/soundService';
import { subscribeSupportThreadHeader } from './services/supportService';
import privateMetalCardImg from './assets/images/private_metal_card_1796639388845.jpg';
import amlCrystalPrismImg from './assets/images/aml_crystal_prism_1796639389569.jpg';
import vaultObsidianHardwareImg from './assets/images/vault_obsidian_hardware_1796636527433.jpg';

export default function App() {
  const [baseCurrencies, setBaseCurrencies] = useState<Currency[]>(INITIAL_CURRENCIES);
  const [customCurrencyRecords, setCustomCurrencyRecords] = useState<CustomCurrencyRecord[]>([]);
  const currencies = React.useMemo(
    () => mergeCurrenciesWithCustom(baseCurrencies, customCurrencyRecords),
    [baseCurrencies, customCurrencyRecords]
  );
  const [cloudNewsItems, setCloudNewsItems] = useState<NewsItem[]>([]);
  const newsItems = React.useMemo(
    () => mergeNewsWithDefaults(cloudNewsItems),
    [cloudNewsItems]
  );
  const [activeTab, setActiveTab] = useState<'exchange' | 'cabinet' | 'rates' | 'reserves' | 'aml' | 'faq'>('exchange');
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [currentOrder, setCurrentOrder] = useState<ExchangeOrder | null>(null);
  const [settings, setSettings] = useState<ExchangeSettings>(() => getExchangeSettings());

  // Modals
  const [isLookupOpen, setIsLookupOpen] = useState(false);
  const [isOperatorOpen, setIsOperatorOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundEnabled());
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);

  const isSupportOpenRef = useRef(false);
  const supportHeaderHydratedRef = useRef(false);
  const prevUnreadUserRef = useRef(0);

  useEffect(() => {
    isSupportOpenRef.current = isSupportOpen;
  }, [isSupportOpen]);

  // Telegram Mini App context
  const [tgContext, setTgContext] = useState<TelegramContextInfo>({
    isTelegram: false,
    tgUser: null,
    platform: 'web',
  });

  // Quick swap pre-selections
  const [preselectedFrom, setPreselectedFrom] = useState('btc');
  const [preselectedTo, setPreselectedTo] = useState('usdt');

  // Rates sync
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);
  const [lastUpdatedRates, setLastUpdatedRates] = useState(new Date());

  const handleUpdateRates = useCallback(async () => {
    setIsRefreshingRates(true);
    try {
      const rateMap = await fetchLiveRates(baseCurrencies);
      setBaseCurrencies((prev) =>
        prev.map((c) => {
          if (rateMap[c.id]) {
            return {
              ...c,
              usdPrice: rateMap[c.id].usdPrice,
              change24h: rateMap[c.id].change24h,
            };
          }
          return c;
        })
      );
      setLastUpdatedRates(new Date());
    } finally {
      setIsRefreshingRates(false);
    }
  }, [baseCurrencies]);

  // Initial and periodic rate refresh
  useEffect(() => {
    handleUpdateRates();
    const interval = setInterval(handleUpdateRates, 45000); // 45s interval
    return () => clearInterval(interval);
  }, []);

  // Hidden Admin Access via URL (#admin, ?admin, /admin) or Ctrl+Shift+A
  useEffect(() => {
    const checkAdminRoute = () => {
      const params = new URLSearchParams(window.location.search);
      const isAdminUrl =
        window.location.hash === '#admin' ||
        window.location.pathname === '/admin' ||
        window.location.pathname.endsWith('/admin') ||
        params.has('admin');
      if (isAdminUrl) {
        setIsAdminOpen(true);
      }
    };

    checkAdminRoute();

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setIsAdminOpen((prev) => !prev);
      }
    };

    window.addEventListener('hashchange', checkAdminRoute);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('hashchange', checkAdminRoute);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Initialize Telegram Mini App SDK (if opened inside Telegram WebView)
  useEffect(() => {
    const info = initTelegramWebApp();
    setTgContext(info);
  }, []);

  // Sync Telegram native BackButton with modals, active order, or secondary tabs
  useEffect(() => {
    if (!tgContext.isTelegram) return;

    const shouldShowBack =
      isSupportOpen ||
      isLookupOpen ||
      isAdminOpen ||
      isOperatorOpen ||
      Boolean(currentOrder) ||
      activeTab !== 'exchange';

    syncTelegramBackButton(shouldShowBack, () => {
      hapticFeedback('light');
      if (isSupportOpen) {
        setIsSupportOpen(false);
      } else if (isLookupOpen) {
        setIsLookupOpen(false);
      } else if (isAdminOpen) {
        setIsAdminOpen(false);
      } else if (isOperatorOpen) {
        setIsOperatorOpen(false);
      } else if (currentOrder) {
        setCurrentOrder(null);
      } else if (activeTab !== 'exchange') {
        setActiveTab('exchange');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }, [
    tgContext.isTelegram,
    isSupportOpen,
    isLookupOpen,
    isAdminOpen,
    isOperatorOpen,
    currentOrder,
    activeTab,
  ]);

  // Verify Firestore connection and sync master gateway wallets, custom coins, and news on mount
  useEffect(() => {
    initAudioUnlock();
    void testConnection();
    const unsubWallets = subscribeMasterWallets(() => {});
    const unsubSettings = subscribeExchangeSettings(setSettings);
    const unsubCustomCoins = subscribeCustomCurrencies(setCustomCurrencyRecords, () => {});
    const unsubNews = subscribeNewsItems(setCloudNewsItems, () => {});
    return () => {
      unsubWallets();
      unsubSettings();
      unsubCustomCoins();
      unsubNews();
    };
  }, []);

  // Firebase Auth + real-time Cloud Firestore user profile subscription
  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!fbUser) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      unsubProfile = subscribeUserProfile(
        fbUser.uid,
        (profile) => {
          setCurrentUser(profile);
          setAuthReady(true);
        },
        () => {
          setAuthReady(true);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  // Listen for incoming operator messages even when LiveSupportModal is closed
  useEffect(() => {
    supportHeaderHydratedRef.current = false;
    prevUnreadUserRef.current = 0;

    if (!currentUser?.id) {
      setUnreadSupportCount(0);
      return;
    }

    const unsubHeader = subscribeSupportThreadHeader(
      currentUser.id,
      (header) => {
        const unread = header?.unreadByUser || 0;
        setUnreadSupportCount(unread);

        if (!supportHeaderHydratedRef.current) {
          prevUnreadUserRef.current = unread;
          supportHeaderHydratedRef.current = true;
          return;
        }

        if (unread > prevUnreadUserRef.current && !isSupportOpenRef.current) {
          playSound('message');
        }
        prevUnreadUserRef.current = unread;
      },
      () => {}
    );

    return () => unsubHeader();
  }, [currentUser?.id]);

  // Automatically link Telegram WebApp chat ID & username to signed-in profile
  useEffect(() => {
    if (!tgContext.isTelegram || !tgContext.tgUser?.id || !currentUser?.id) return;
    const tgId = String(tgContext.tgUser.id);
    const tgUser = tgContext.tgUser.username || undefined;
    if (currentUser.telegramChatId !== tgId || (tgUser && currentUser.telegramUsername !== tgUser)) {
      void updateUserTelegramInfo({
        userId: currentUser.id,
        telegramChatId: tgId,
        telegramUsername: tgUser,
      }).catch(() => {});
    }
  }, [tgContext.isTelegram, tgContext.tgUser?.id, tgContext.tgUser?.username, currentUser?.id, currentUser?.telegramChatId, currentUser?.telegramUsername]);

  const handleOrderCreated = (order: ExchangeOrder) => {
    saveOrder(order);
    setCurrentOrder(order);
    const fSym = currencies.find((c) => c.id === order.fromCurrencyId)?.symbol || order.fromCurrencyId.toUpperCase();
    const tSym = currencies.find((c) => c.id === order.toCurrencyId)?.symbol || order.toCurrencyId.toUpperCase();
    void notifyTelegramAdmin('order_created', {
      orderId: order.id,
      fromAmount: order.fromAmount,
      fromSymbol: fSym,
      toAmount: order.toAmount.toFixed(4),
      toSymbol: tSym,
      recipientBankName: order.recipientBankName,
      recipientAddress: order.recipientAddress,
      userLogin: currentUser?.login,
    });
  };

  const handleOrderUpdated = (order: ExchangeOrder) => {
    saveOrder(order);
    setCurrentOrder(order);
  };

  const handleQuickSwap = (currencyId: string) => {
    if (currencyId === 'usdt') {
      setPreselectedFrom('btc');
      setPreselectedTo('usdt');
    } else {
      setPreselectedFrom(currencyId);
      setPreselectedTo('usdt');
    }
    setCurrentOrder(null);
    setActiveTab('exchange');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#06080C] text-slate-100 flex flex-col selection:bg-emerald-500/25 selection:text-emerald-200">
      {/* Top Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
        }}
        onOpenLookup={() => setIsLookupOpen(true)}
        onOpenSupport={() => setIsSupportOpen(true)}
        currentUser={currentUser}
        isPaused={settings.isExchangePaused}
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          initAudioUnlock();
          const next = !soundEnabled;
          setSoundEnabled(next);
          setSoundEnabledState(next);
          if (next) playSound('outgoing');
        }}
        unreadSupportCount={unreadSupportCount}
      />

      {/* Live Market Quote Marquee Ticker */}
      <div className="border-b border-white/[0.06] bg-[#080B10] py-2 sm:py-2.5 overflow-hidden">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 flex items-center gap-3 sm:gap-4 text-xs">
          {/* Pinned Ticker Label */}
          <div className="flex items-center gap-1.5 text-[#E2C98F] font-medium shrink-0 pr-3 sm:pr-4 border-r border-white/[0.08]">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden xs:inline sm:inline">Котировки</span>
          </div>

          {/* Seamless Scrolling Marquee */}
          <div className="relative flex-1 min-w-0 overflow-hidden ticker-wrapper">
            <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-[#080B10] to-transparent z-10" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#080B10] to-transparent z-10" />

            <div className="animate-ticker items-center">
              {[...currencies, ...currencies].map((c, idx) => {
                const isPos = c.change24h >= 0;
                return (
                  <button
                    key={`${c.id}-${idx}`}
                    type="button"
                    onClick={() => handleQuickSwap(c.id)}
                    className="flex items-center gap-2 px-4 py-0.5 text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 border-r border-white/[0.06]"
                  >
                    <CurrencyIcon currency={c} size="sm" />
                    <span className="font-semibold text-slate-200">{c.symbol}</span>
                    <span className="font-mono text-white tabular-nums">
                      {c.type === 'fiat' && c.symbol === 'RUB'
                        ? `${(1 / c.usdPrice).toFixed(1)} ₽`
                        : `$${c.usdPrice >= 1 ? c.usdPrice.toLocaleString('en-US', { maximumFractionDigits: 2 }) : c.usdPrice.toFixed(4)}`}
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isPos ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isPos ? `+${c.change24h}%` : `${c.change24h}%`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pinned Right Trust Note */}
          <div className="hidden xl:flex items-center gap-3 text-slate-400 text-[11px] whitespace-nowrap shrink-0 pl-4 border-l border-white/[0.08]">
            <span>Авто-выплата 2–5 мин</span>
            <span aria-hidden="true">·</span>
            <span>Без обязательного KYC до $15,000</span>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="relative flex-1 overflow-x-hidden bg-obsidian-canvas">
        <AtmosphericBackdrop />
        <div className="relative z-10 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-12">
          {/* TAB: EXCHANGE */}
          {activeTab === 'exchange' && (
            <div className="space-y-9 sm:space-y-16">
              {currentOrder ? (
                <OrderProcessingView
                  order={currentOrder}
                  currencies={currencies}
                  onOrderUpdated={handleOrderUpdated}
                  onNewExchange={() => setCurrentOrder(null)}
                />
              ) : (
                <>
                  {/* News & Announcements Carousel on Home Screen */}
                  <NewsCarousel
                    items={newsItems}
                    currencies={currencies}
                    onQuickAction={(fromId, toId) => {
                      if (fromId && currencies.some((c) => c.id === fromId)) {
                        setPreselectedFrom(fromId);
                      }
                      if (toId && currencies.some((c) => c.id === toId)) {
                        setPreselectedTo(toId);
                      }
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />

                  {/* Compact Mobile Hero Intro above Exchange Widget */}
                  <div className="lg:hidden space-y-1.5 pt-0.5">
                    <p className="text-[11px] font-medium text-[#E2C98F] tracking-wide">
                      Частный некастодиальный деск · Выплаты 24/7
                    </p>
                    <h1 className="font-display text-lg sm:text-2xl font-semibold text-white tracking-tight leading-snug text-balance">
                      Мгновенный обмен цифровых активов без скрытых комиссий
                    </h1>
                  </div>

                  {/* Institutional 12-Column Asymmetric Hero Split */}
                  <section className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-start">
                    {/* Left Column: Value Prop, Quantitative Metrics & Popular Pairs (2nd on mobile, 1st on desktop) */}
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                      className="order-2 lg:order-1 lg:col-span-6 space-y-6 sm:space-y-8 lg:pt-4"
                    >
                      <div className="hidden lg:block space-y-4">
                        <p className="text-xs font-medium text-[#E2C98F] tracking-wide">
                          Частный некастодиальный деск · Выплаты 24/7
                        </p>

                        <h1 className="font-display text-2xl sm:text-3xl lg:text-[2.55rem] font-semibold text-white tracking-tight leading-[1.15] text-balance">
                          Мгновенный обмен цифровых активов без скрытых комиссий
                        </h1>

                        <p className="text-sm sm:text-base text-slate-400 max-w-xl leading-relaxed">
                          Прямой обмен Bitcoin, Ethereum, USDT, TON и переводов на карты банков РФ и СБП. Прозрачная фиксация курса, встроенный AML-скрининг и защита сделок через личный кабинет.
                        </p>
                      </div>

                      {/* 3-Metric Hairline Strip */}
                      <div className="grid grid-cols-3 border-y border-white/[0.08] py-4 sm:py-5 divide-x divide-white/[0.08]">
                        <div className="pr-2 sm:pr-4">
                          <div className="font-mono text-base sm:text-2xl font-bold text-white tabular-nums">
                            ${(currencies.reduce((sum, c) => sum + c.reserve * c.usdPrice, 0) / 1000000).toFixed(1)}M
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-400 mt-1 leading-tight">Резервов On-Chain</div>
                        </div>

                        <div className="px-2.5 sm:px-4">
                          <div className="font-mono text-base sm:text-2xl font-bold text-emerald-400 tabular-nums">
                            2–5 мин
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-400 mt-1 leading-tight">Средняя выплата</div>
                        </div>

                        <div className="pl-2.5 sm:pl-4">
                          <div className="font-mono text-base sm:text-2xl font-bold text-[#E2C98F] tabular-nums">
                            {settings.serviceFeePercent}%
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-400 mt-1 leading-tight">Комиссия сервиса</div>
                        </div>
                      </div>

                      {/* Popular Directions Live Matrix */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="text-sm font-semibold text-white">Популярные направления</h2>
                          <button
                            onClick={() => setActiveTab('rates')}
                            className="text-xs text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1 transition-colors"
                          >
                            <span>Все котировки</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {[
                            { fromId: 'btc', toId: 'usdt', label: 'BTC → USDT', sub: 'Bitcoin → Tether TRC-20' },
                            { fromId: 'usdt', toId: 'rub', label: 'USDT → RUB', sub: 'Tether → СБП / Карта РФ' },
                            { fromId: 'ecr', toId: 'usdt', label: 'ECR → USDT', sub: 'ecurrency → Tether TRC-20' },
                            { fromId: 'ton', toId: 'usdt', label: 'TON → USDT', sub: 'Toncoin → Tether' },
                            ...customCurrencyRecords
                              .filter(
                                (c) =>
                                  c.popular &&
                                  !['btc', 'usdt', 'ecr', 'ton', 'rub'].includes(c.id)
                              )
                              .slice(0, 2)
                              .map((c) => ({
                                fromId: c.id,
                                toId: 'usdt',
                                label: `${c.symbol} → USDT`,
                                sub: `${c.name} → Tether`,
                              })),
                          ].map((pair) => {
                            const f = currencies.find((c) => c.id === pair.fromId);
                            const t = currencies.find((c) => c.id === pair.toId);
                            const rate = f && t ? f.usdPrice / t.usdPrice : 0;
                            const isSelected = preselectedFrom === pair.fromId && preselectedTo === pair.toId;

                            return (
                              <button
                                key={pair.label}
                                onClick={() => {
                                  setPreselectedFrom(pair.fromId);
                                  setPreselectedTo(pair.toId);
                                }}
                                className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                                  isSelected
                                    ? 'bg-[#121926] border-emerald-500/45 shadow-lg shadow-black/40'
                                    : 'bg-[#0C1017] hover:bg-[#111722] border-white/[0.08] hover:border-white/[0.16]'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {f && <CurrencyIcon currency={f} size="md" />}
                                  <div className="min-w-0">
                                    <div className="font-semibold text-xs text-white truncate">
                                      {pair.label}
                                    </div>
                                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">{pair.sub}</div>
                                  </div>
                                </div>

                                <div className="flex flex-col items-end gap-1 shrink-0">
                                  {rate > 0 && (
                                    <div className="font-mono text-xs text-emerald-400 tabular-nums font-medium">
                                      {rate >= 100
                                        ? Math.round(rate).toLocaleString('en-US')
                                        : rate.toFixed(2)}
                                    </div>
                                  )}
                                  {f && (
                                    <MiniSparkline seed={pair.label} change24h={f.change24h} width={52} height={14} />
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>

                    {/* Right Column: Dominant Focal Exchange Terminal (1st on mobile, 2nd on desktop) */}
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                      className="order-1 lg:order-2 lg:col-span-6"
                    >
                      <ExchangeWidget
                        currencies={currencies}
                        onOrderCreated={handleOrderCreated}
                        settings={settings}
                        preselectedFromId={preselectedFrom}
                        preselectedToId={preselectedTo}
                        currentUser={currentUser}
                      />
                    </motion.div>
                  </section>

                  {/* Hairline-Ruled Core Guarantees Strip */}
                  <section className="border-t border-white/[0.08] pt-10">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                      <div className="space-y-2">
                        <div className="font-mono text-xs text-[#E2C98F]">01.</div>
                        <h3 className="text-sm font-semibold text-white">Автоматический шлюз</h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Отправка средств сразу после первого подтверждения транзакции в блокчейне без ручной очереди.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="font-mono text-xs text-[#E2C98F]">02.</div>
                        <h3 className="text-sm font-semibold text-white">Карты РФ и СБП</h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Прямой ввод и вывод в рублях на карты Сбербанка, Т-Банка, МИР и по номеру телефона СБП.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="font-mono text-xs text-[#E2C98F]">03.</div>
                        <h3 className="text-sm font-semibold text-white">Ончейн AML-контроль</h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Проверка чистоты адресов до совершения обмена и прозрачный арбитраж при блокировках.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="font-mono text-xs text-[#E2C98F]">04.</div>
                        <h3 className="text-sm font-semibold text-white">Личный кабинет и депозиты</h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Хранение балансов, прямые крипто-депозиты с проверкой TXID и живая поддержка 24/7.
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 2-Column Editorial Visual Pillar Grid */}
                  <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Fiat & Private Card Settlement */}
                    <div className="surface-luxury rounded-2xl overflow-hidden group relative min-h-[270px] flex flex-col justify-end bg-[#07090D]">
                      <img
                        src={privateMetalCardImg}
                        alt="Премиальная банковская карта для мгновенных расчётов в рублях и по СБП"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#06080C] via-[#06080C]/75 to-[#06080C]/20 pointer-events-none" />
                      <div className="relative z-10 p-6 sm:p-7 space-y-3">
                        <p className="text-[11px] font-medium text-[#E2C98F] tracking-wide">
                          Рублевый деск и СБП · До 15 млн ₽
                        </p>
                        <h3 className="font-display text-lg sm:text-xl font-semibold text-white leading-snug text-balance">
                          Прямые расчёты на карты банков РФ
                        </h3>
                        <p className="text-xs text-slate-300/90 leading-relaxed max-w-md">
                          Мгновенный вывод USDT, BTC и TON на Сбербанк, Т-Банк, Альфа-Банк и по СБП без скрытых комиссий шлюзов.
                        </p>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPreselectedFrom('usdt');
                              setPreselectedTo('rub');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-[#E2C98F] text-white hover:text-[#080B10] border border-white/[0.14] hover:border-transparent text-xs font-semibold transition-colors"
                          >
                            <span>Обменять USDT → RUB</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* AML Optical Engine */}
                    <div className="surface-luxury rounded-2xl overflow-hidden group relative min-h-[270px] flex flex-col justify-end bg-[#07090D]">
                      <img
                        src={amlCrystalPrismImg}
                        alt="Оптическая система ончейн AML-аналитики транзакций и адресов"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#06080C] via-[#06080C]/75 to-[#06080C]/20 pointer-events-none" />
                      <div className="relative z-10 p-6 sm:p-7 space-y-3">
                        <p className="text-[11px] font-medium text-emerald-400 tracking-wide">
                          AML Compliance Engine · 12+ источников
                        </p>
                        <h3 className="font-display text-lg sm:text-xl font-semibold text-white leading-snug text-balance">
                          Ончейн-проверка чистоты адресов
                        </h3>
                        <p className="text-xs text-slate-300/90 leading-relaxed max-w-md">
                          Анализ рисков входящих транзакций до совершения обмена и прозрачный протокол защиты средств в личном кабинете.
                        </p>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('aml');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-emerald-500 text-white hover:text-[#04120C] border border-white/[0.14] hover:border-transparent text-xs font-semibold transition-colors"
                          >
                            <span>Проверить кошелёк</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Private Custody & Hardware Security Showcase */}
                  <section className="surface-luxury rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                    <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between space-y-6">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-xs font-medium text-[#E2C98F]">
                          <ShieldCheck className="w-4 h-4" />
                          <span>Multi-Sig Custody & Private Desk</span>
                        </div>
                        <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight text-balance leading-snug">
                          Аппаратная защита ликвидности и персональный арбитраж
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                          Резервы платформы распределены по холодным мультисиг-хранилищам 3-of-5, а каждый ончейн-депозит в личном кабинете верифицируется напрямую через блокчейн-обозреватели. Для спорных или крупных сделок предусмотрен ручной арбитраж с выплатой на подтверждённые реквизиты клиента.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('reserves');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold text-xs rounded-xl transition-colors"
                        >
                          Аудит резервов
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('cabinet');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="px-4 py-2.5 bg-white/[0.05] hover:bg-white/[0.09] text-slate-200 border border-white/[0.1] font-medium text-xs rounded-xl transition-colors"
                        >
                          Открыть личный кабинет
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-6 relative min-h-[240px] lg:min-h-full bg-[#07090D]">
                      <img
                        src={vaultObsidianHardwareImg}
                        alt="Аппаратный криптографический модуль хранения ликвидности KryptonEX"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="hidden lg:block absolute inset-0 bg-gradient-to-r from-[#0F131C] via-[#0F131C]/20 to-transparent pointer-events-none" />
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          {/* TAB: CABINET (ЛИЧНЫЙ КАБИНЕТ / АВТОРИЗАЦИЯ) */}
          {activeTab === 'cabinet' && (
            !authReady ? (
              <div className="max-w-md mx-auto py-16 text-center text-xs text-slate-400">
                Подключение к облачному кабинету...
              </div>
            ) : currentUser ? (
              <UserCabinet
                user={currentUser}
                currencies={currencies}
                onUserUpdated={(updated) => setCurrentUser(updated)}
                onOpenSupport={() => setIsSupportOpen(true)}
              />
            ) : (
              <CabinetAuthGate
                pendingGoogleUser={firebaseUser}
                isTelegramWebApp={tgContext.isTelegram}
                telegramUsername={tgContext.tgUser?.username}
                telegramChatId={tgContext.tgUser?.id ? String(tgContext.tgUser.id) : undefined}
                onAuthenticated={(user) => setCurrentUser(user)}
                onCancelPendingGoogle={() => {
                  setFirebaseUser(null);
                  setCurrentUser(null);
                }}
              />
            )
          )}

          {/* TAB: RATES */}
          {activeTab === 'rates' && (
            <div className="space-y-6">
              <div className="max-w-6xl mx-auto space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  Котировки и курсы криптовалют
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Актуальные рыночные курсы цифровых активов с расчетом в долларах США и российских рублях.
                </p>
              </div>

              <MarketRatesTable
                currencies={currencies}
                onQuickSwap={handleQuickSwap}
                onRefreshRates={handleUpdateRates}
                isRefreshing={isRefreshingRates}
                lastUpdated={lastUpdatedRates}
              />
            </div>
          )}

          {/* TAB: RESERVES */}
          {activeTab === 'reserves' && (
            <ReservesView
              currencies={currencies}
              onSelectCurrencyForSwap={handleQuickSwap}
            />
          )}

          {/* TAB: AML CHECK */}
          {activeTab === 'aml' && <AmlChecker />}

          {/* TAB: FAQ */}
          {activeTab === 'faq' && (
            <FaqSection onOpenSupport={() => setIsSupportOpen(true)} />
          )}
        </div>
      </main>

      {/* Desktop Floating Support Button (on mobile, Support is in Header bar) */}
      <button
        onClick={() => setIsSupportOpen(true)}
        className="hidden md:flex fixed bottom-5 right-5 z-40 px-4 py-3 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] rounded-xl shadow-xl shadow-black/40 transition-colors items-center gap-2 font-bold text-xs"
        title="Онлайн-поддержка 24/7"
      >
        <Headphones className="w-4 h-4" />
        <span>Поддержка 24/7</span>
        {unreadSupportCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#04120C] text-emerald-400 text-[10px] font-bold flex items-center justify-center leading-none">
            {unreadSupportCount}
          </span>
        )}
      </button>

      {/* Mobile Fixed Thumb-Zone Bottom Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
      />

      {/* Footer */}
      <Footer
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenSupport={() => setIsSupportOpen(true)}
      />

      {/* Modals */}
      <OrderLookupModal
        isOpen={isLookupOpen}
        onClose={() => setIsLookupOpen(false)}
        currencies={currencies}
        onSelectOrder={(ord) => {
          setCurrentOrder(ord);
          setActiveTab('exchange');
        }}
      />

      <OperatorDeskModal
        isOpen={isOperatorOpen}
        onClose={() => setIsOperatorOpen(false)}
        currencies={currencies}
        settings={settings}
        onSettingsChange={(newSettings) => setSettings(newSettings)}
        onOrderSelected={(ord) => {
          setCurrentOrder(ord);
          setActiveTab('exchange');
        }}
      />

      {/* Dedicated Admin Portal (accessed via #admin, ?admin, /admin, Ctrl+Shift+A, or discreet footer link) */}
      <AdminPortal
        isOpen={isAdminOpen}
        onClose={() => {
          setIsAdminOpen(false);
          if (window.location.hash === '#admin' || window.location.pathname === '/admin') {
            window.history.replaceState(null, '', '/');
          }
        }}
        currencies={currencies}
        onSettingsChange={(next) => setSettings(next)}
      />

      <LiveSupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        currentUser={currentUser}
        onOpenCabinet={() => setActiveTab('cabinet')}
      />
    </div>
  );
}
