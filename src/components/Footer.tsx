import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface FooterProps {
  onSelectTab: (tab: 'exchange' | 'cabinet' | 'rates' | 'reserves' | 'aml' | 'faq') => void;
  onOpenSupport: () => void;
  onOpenAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectTab, onOpenSupport, onOpenAdmin }) => {
  return (
    <footer className="border-t border-white/[0.07] bg-[#05070A] text-slate-400 text-xs py-10 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-8 border-b border-white/[0.06]">
          <div>
            <div className="flex items-center gap-2.5">
              <svg
                width="24"
                height="24"
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <rect width="28" height="28" rx="7" fill="#0D1118" stroke="rgba(255,255,255,0.12)" />
                <path d="M8 9.5H16.5L13.5 6.5" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M20 18.5H11.5L14.5 21.5" stroke="#E2E8F0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="font-display font-bold text-base text-white tracking-tight">
                Krypton<span className="text-emerald-400">EX</span>
              </span>
            </div>
            <p className="text-slate-500 text-xs mt-2.5 max-w-sm leading-relaxed">
              Сервис мгновенного обмена цифровых активов с личными кабинетами,
              ончейн-депозитами и арбитражной защитой сделок.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
            <button onClick={() => onSelectTab('exchange')} className="hover:text-white transition-colors">
              Обменник
            </button>
            <button onClick={() => onSelectTab('cabinet')} className="hover:text-white transition-colors">
              Личный кабинет
            </button>
            <button onClick={() => onSelectTab('rates')} className="hover:text-white transition-colors">
              Курсы валют
            </button>
            <button onClick={() => onSelectTab('reserves')} className="hover:text-white transition-colors">
              Резервы
            </button>
            <button onClick={() => onSelectTab('aml')} className="hover:text-white transition-colors">
              AML-проверка
            </button>
            <button onClick={() => onSelectTab('faq')} className="hover:text-white transition-colors">
              FAQ
            </button>
            <button onClick={onOpenSupport} className="text-emerald-400 hover:text-emerald-300 transition-colors font-medium">
              Поддержка 24/7
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <div>
            © {new Date().getFullYear()} KryptonEX. Все права защищены.
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>TLS 1.3 Encryption</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>FATF / AML Compliant</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-slate-600 hover:text-slate-300 transition-colors"
            >
              Вход оператора
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
