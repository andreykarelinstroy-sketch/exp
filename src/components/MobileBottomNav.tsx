import React from 'react';
import {
  ArrowLeftRight,
  TrendingUp,
  User,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { UserProfile } from '../types/user';
import { hapticFeedback } from '../services/telegramWebApp';

export type AppTab = 'exchange' | 'cabinet' | 'rates' | 'reserves' | 'aml' | 'faq';

interface MobileBottomNavProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  currentUser: UserProfile | null;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  currentUser,
}) => {
  const items: Array<{
    id: Exclude<AppTab, 'faq'>;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'exchange', label: 'Обмен', Icon: ArrowLeftRight },
    { id: 'rates', label: 'Курсы', Icon: TrendingUp },
    { id: 'cabinet', label: 'Кабинет', Icon: User },
    { id: 'reserves', label: 'Резервы', Icon: Layers },
    { id: 'aml', label: 'AML', Icon: ShieldCheck },
  ];

  return (
    <nav
      aria-label="Мобильная навигация"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#07090E]/95 backdrop-blur-xl border-t border-white/[0.08] pb-[max(0.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-5 max-w-lg mx-auto">
        {items.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          const showAlert =
            id === 'cabinet' && Boolean(currentUser?.withdrawalsFrozen || currentUser?.disputeOpen);

          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                hapticFeedback('selection');
                setActiveTab(id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[54px] pt-1.5 pb-1 px-1 transition-colors active:scale-95 ${
                isActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-emerald-400 rounded-b" />
              )}
              <div className="relative">
                <Icon className="w-[18px] h-[18px]" />
                {showAlert && (
                  <span
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#07090E]"
                    aria-label="Требуется внимание"
                  />
                )}
              </div>
              <span className="text-[11px] font-medium leading-none tracking-tight">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
