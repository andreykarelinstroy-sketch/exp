import React from 'react';
import {
  Search,
  User,
  ShieldAlert,
  Headphones,
  HelpCircle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { UserProfile } from '../types/user';
import { hapticFeedback } from '../services/telegramWebApp';

interface HeaderProps {
  activeTab: 'exchange' | 'cabinet' | 'rates' | 'reserves' | 'aml' | 'faq';
  setActiveTab: (tab: 'exchange' | 'cabinet' | 'rates' | 'reserves' | 'aml' | 'faq') => void;
  onOpenLookup: () => void;
  onOpenSupport: () => void;
  currentUser: UserProfile | null;
  isPaused: boolean;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  unreadSupportCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenLookup,
  onOpenSupport,
  currentUser,
  isPaused,
  soundEnabled = true,
  onToggleSound,
  unreadSupportCount = 0,
}) => {
  const navItems: Array<{ id: HeaderProps['activeTab']; label: string }> = [
    { id: 'exchange', label: 'Обмен' },
    { id: 'cabinet', label: 'Кабинет' },
    { id: 'rates', label: 'Курсы' },
    { id: 'reserves', label: 'Резервы' },
    { id: 'aml', label: 'AML' },
    { id: 'faq', label: 'FAQ' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#06080C]/92 backdrop-blur-xl pt-safe">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-3 lg:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          onClick={() => {
            hapticFeedback('light');
            setActiveTab('exchange');
          }}
          className="flex items-center gap-2 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg py-1 whitespace-nowrap shrink-0"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="shrink-0 transition-transform duration-200 group-hover:scale-105 md:w-[30px] md:h-[30px]"
            aria-hidden="true"
          >
            <rect width="28" height="28" rx="7" fill="#0D1118" stroke="rgba(226,201,143,0.28)" />
            <path d="M8 9.5H16.5L13.5 6.5" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M20 18.5H11.5L14.5 21.5" stroke="#E2C98F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M8 14H20" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
          <span className="font-display text-[15px] sm:text-[17px] font-semibold tracking-tight text-white">
            Krypton<span className="text-emerald-400">EX</span>
          </span>
        </button>

        {/* Zone 2: Desktop typographic navigation links */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-7 h-full">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative h-full flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'cabinet' && currentUser?.withdrawalsFrozen && (
                  <ShieldAlert className="w-3.5 h-3.5 text-red-400 ml-1.5" aria-label="Вывод ограничен" />
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-emerald-500 rounded-t" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Action Cluster */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onToggleSound && (
            <button
              type="button"
              onClick={() => {
                hapticFeedback('light');
                onToggleSound();
              }}
              className={`flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
                soundEnabled
                  ? 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/[0.08]'
                  : 'bg-white/[0.02] text-slate-500 border-white/[0.06]'
              }`}
              title={soundEnabled ? 'Выключить звук уведомлений' : 'Включить звук уведомлений'}
              aria-label={soundEnabled ? 'Выключить звук уведомлений' : 'Включить звук уведомлений'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              hapticFeedback('light');
              setActiveTab('faq');
            }}
            className={`md:hidden flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
              activeTab === 'faq'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-white/[0.04] text-slate-300 border-white/[0.08]'
            }`}
            title="Вопросы и ответы (FAQ)"
            aria-label="Вопросы и ответы"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              hapticFeedback('light');
              onOpenSupport();
            }}
            className="md:hidden relative flex items-center justify-center w-9 h-9 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 rounded-lg transition-colors"
            title="Онлайн-поддержка 24/7"
            aria-label="Чат с поддержкой"
          >
            <Headphones className="w-4 h-4" />
            {unreadSupportCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-400 text-[#04120C] text-[10px] font-bold flex items-center justify-center leading-none">
                {unreadSupportCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              hapticFeedback('light');
              onOpenLookup();
            }}
            className="flex items-center justify-center gap-1.5 min-w-[36px] h-9 px-2.5 sm:px-3 text-xs font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Проверить статус обмена"
            aria-label="Поиск и статус заявки"
          >
            <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Статус</span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticFeedback('light');
              setActiveTab('cabinet');
            }}
            className={`flex items-center gap-1.5 h-9 px-2.5 sm:px-3.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 border ${
              activeTab === 'cabinet'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border-white/[0.08]'
            }`}
            title="Личный кабинет клиента"
          >
            <User className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">
              {currentUser ? `@${currentUser.login}` : 'Войти / Кабинет'}
            </span>
            <span className="sm:hidden">
              {currentUser ? `@${currentUser.login.slice(0, 7)}` : 'ЛК'}
            </span>
          </button>
        </div>
      </div>

      {isPaused && (
        <div className="bg-amber-950/90 border-b border-amber-800/50 px-4 py-2 text-center text-xs text-amber-200">
          Внимание: Прием новых заявок временно приостановлен оператором на техническое обслуживание.
        </div>
      )}
    </header>
  );
};
