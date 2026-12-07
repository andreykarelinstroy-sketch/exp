import React, { useState } from 'react';
import { ShieldCheck, Check, ArrowUpRight } from 'lucide-react';
import { Currency } from '../types/crypto';
import { CurrencyIcon } from './CurrencyIcon';

interface ReservesViewProps {
  currencies: Currency[];
  onSelectCurrencyForSwap: (currencyId: string) => void;
}

export const ReservesView: React.FC<ReservesViewProps> = ({
  currencies,
  onSelectCurrencyForSwap,
}) => {
  const [requestedCurrency, setRequestedCurrency] = useState<string | null>(null);
  const [requestSent, setRequestSent] = useState(false);

  const totalReserveUsd = currencies.reduce((acc, c) => {
    return acc + c.reserve * c.usdPrice;
  }, 0);

  const handleRequestReserve = (symbol: string) => {
    setRequestedCurrency(symbol);
    setRequestSent(true);
    setTimeout(() => {
      setRequestSent(false);
      setRequestedCurrency(null);
    }, 3000);
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      {/* Top Banner */}
      <div className="surface-luxury rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <span className="text-xs font-medium text-[#E2C98F]">
            Proof of Reserves (PoR)
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white mt-1 tracking-tight">
            Резервы ликвидности обменника
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-xl leading-relaxed">
            Все указанные средства физически обеспечены на мультисиг-кошельках и готовы к мгновенной автоматической выплате без задержек.
          </p>
        </div>

        <div className="p-4 bg-[#07090D] border border-white/[0.08] rounded-xl text-left md:text-right shrink-0">
          <span className="text-xs text-slate-400 block">Совокупный резерв</span>
          <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
            ${totalReserveUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex items-center md:justify-end gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Multi-Sig Safe 3/5</span>
          </div>
        </div>
      </div>

      {requestSent && (
        <div className="p-3 bg-emerald-500/15 border border-emerald-500/35 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>
            Запрос на пополнение резерва <strong>{requestedCurrency}</strong> передан казначейству. Дополнительная ликвидность поступит в течение 10 минут.
          </span>
        </div>
      )}

      {/* Grid of reserves */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {currencies.map((c) => {
          const usdValue = c.reserve * c.usdPrice;
          return (
            <div
              key={c.id}
              className="bg-[#0D1118] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-5 transition-colors flex flex-col justify-between space-y-4"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <CurrencyIcon currency={c} size="lg" />
                  <div>
                    <h4 className="font-semibold text-white text-sm">{c.symbol}</h4>
                    <span className="text-xs text-slate-400">{c.name}</span>
                  </div>
                </div>

                <span className="text-[11px] font-mono text-slate-400">
                  {c.type === 'crypto' ? 'On-Chain' : 'Банк РФ'}
                </span>
              </div>

              <div>
                <span className="text-xs text-slate-400">Доступно к обмену:</span>
                <div className="font-mono text-xl font-bold text-white tabular-nums mt-0.5">
                  {c.reserve >= 1000
                    ? Math.floor(c.reserve).toLocaleString('ru-RU')
                    : c.reserve.toFixed(2)}{' '}
                  <span className="text-sm font-normal text-slate-400">{c.symbol}</span>
                </div>
                <div className="font-mono text-xs text-emerald-400 tabular-nums mt-0.5">
                  ≈ ${usdValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <button
                  onClick={() => handleRequestReserve(c.symbol)}
                  className="text-xs text-slate-400 hover:text-white transition-colors py-1"
                >
                  Запросить больше
                </button>

                <button
                  onClick={() => onSelectCurrencyForSwap(c.id)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 font-medium rounded-lg text-xs transition-colors flex items-center gap-1"
                >
                  <span>Купить / Продать</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
