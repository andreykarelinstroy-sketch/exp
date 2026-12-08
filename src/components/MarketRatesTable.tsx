import React, { useState } from 'react';
import { Search, RefreshCw, ArrowRight } from 'lucide-react';
import { Currency } from '../types/crypto';
import { CurrencyIcon } from './CurrencyIcon';
import { MiniSparkline } from './MiniSparkline';

interface MarketRatesTableProps {
  currencies: Currency[];
  onQuickSwap: (currencyId: string) => void;
  onRefreshRates: () => Promise<void>;
  isRefreshing: boolean;
  lastUpdated: Date;
}

export const MarketRatesTable: React.FC<MarketRatesTableProps> = ({
  currencies,
  onQuickSwap,
  onRefreshRates,
  isRefreshing,
  lastUpdated,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'crypto' | 'fiat'>('all');

  const rubCurrency = currencies.find((c) => c.id === 'rub');
  const usdToRub = rubCurrency ? 1 / rubCurrency.usdPrice : 98.5;

  const filtered = currencies.filter((c) => {
    if (filter === 'crypto' && c.type !== 'crypto') return false;
    if (filter === 'fiat' && c.type !== 'fiat') return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    return c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
  });

  return (
    <div className="w-full max-w-6xl mx-auto space-y-5">
      {/* Table controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#0D1118] border border-white/[0.08] rounded-xl overflow-x-auto no-scrollbar">
          <button
            onClick={() => setFilter('all')}
            className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              filter === 'all'
                ? 'bg-white/[0.09] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Все валюты ({currencies.length})
          </button>
          <button
            onClick={() => setFilter('crypto')}
            className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              filter === 'crypto'
                ? 'bg-white/[0.09] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Криптовалюта
          </button>
          <button
            onClick={() => setFilter('fiat')}
            className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              filter === 'fiat'
                ? 'bg-white/[0.09] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Банки РФ / Фиат
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск валюты..."
              className="w-full pl-9 pr-3 py-2 sm:py-1.5 bg-[#0D1118] border border-white/[0.09] rounded-xl text-base sm:text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            onClick={onRefreshRates}
            disabled={isRefreshing}
            className="min-h-[40px] sm:min-h-0 flex items-center gap-1.5 px-3 py-1.5 bg-[#0D1118] hover:bg-[#131924] border border-white/[0.09] rounded-xl text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
            title="Обновить котировки"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
            <span className="hidden sm:inline">Обновить</span>
          </button>
        </div>
      </div>

      {/* Main Table */}
      <div className="surface-luxury rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#090C12] text-slate-400 font-semibold">
                <th className="py-3 px-2.5 sm:px-4">Актив</th>
                <th className="py-3 px-2.5 sm:px-4 text-right">USD</th>
                <th className="py-3 px-2.5 sm:px-4 text-right hidden xs:table-cell sm:table-cell">RUB</th>
                <th className="py-3 px-2.5 sm:px-4 text-right">24ч</th>
                <th className="py-3 px-4 text-right hidden md:table-cell">Динамика 24ч</th>
                <th className="py-3 px-4 text-right hidden sm:table-cell">Доступный резерв</th>
                <th className="py-3 px-2.5 sm:px-4 text-right">Обмен</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((c) => {
                const isPositive = c.change24h >= 0;
                const priceRub = c.type === 'fiat' && c.symbol === 'RUB' ? 1 : c.usdPrice * usdToRub;

                return (
                  <tr key={c.id} className="hover:bg-white/[0.025] transition-colors">
                    {/* Asset name & logo */}
                    <td className="py-3 px-2.5 sm:px-4">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <CurrencyIcon currency={c} size="md" />
                        <div className="min-w-0">
                          <div className="font-semibold text-white flex items-center gap-1.5">
                            <span>{c.symbol}</span>
                            {c.type === 'fiat' && (
                              <span className="hidden sm:inline text-[10px] text-[#E2C98F] font-medium">ФИАТ</span>
                            )}
                          </div>
                          <span className="text-slate-400 text-[11px] truncate max-w-[85px] sm:max-w-[120px] block">
                            {c.name}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* USD Price */}
                    <td className="py-3 px-2.5 sm:px-4 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                      {c.type === 'fiat' && c.symbol === 'RUB'
                        ? `$${c.usdPrice.toFixed(4)}`
                        : `$${c.usdPrice >= 1 ? c.usdPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : c.usdPrice.toFixed(4)}`}
                    </td>

                    {/* RUB Price */}
                    <td className="py-3 px-2.5 sm:px-4 text-right font-mono tabular-nums text-slate-200 hidden xs:table-cell sm:table-cell whitespace-nowrap">
                      {priceRub >= 1
                        ? `${priceRub.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ₽`
                        : `${priceRub.toFixed(4)} ₽`}
                    </td>

                    {/* 24h Change */}
                    <td
                      className={`py-3 px-2.5 sm:px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                        isPositive ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isPositive ? `+${c.change24h}%` : `${c.change24h}%`}
                    </td>

                    {/* 24h Mini Sparkline */}
                    <td className="py-3 px-4 hidden md:table-cell">
                      <div className="flex justify-end">
                        <MiniSparkline seed={c.id} change24h={c.change24h} width={84} height={24} />
                      </div>
                    </td>

                    {/* Reserve */}
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400 hidden sm:table-cell whitespace-nowrap">
                      {c.reserve >= 1000 ? Math.floor(c.reserve).toLocaleString('ru-RU') : c.reserve.toFixed(2)}{' '}
                      {c.symbol}
                    </td>

                    {/* Quick Swap CTA */}
                    <td className="py-3 px-2.5 sm:px-4 text-right">
                      <button
                        onClick={() => onQuickSwap(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 sm:py-1.5 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 font-semibold rounded-lg transition-all text-xs border border-emerald-500/20"
                      >
                        <span className="hidden sm:inline">Обменять</span>
                        <ArrowRight className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer timestamp */}
        <div className="py-3 px-4 bg-slate-900/60 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
          <span>Котировки синхронизируются в реальном времени с CoinGecko API</span>
          <span className="font-mono">
            Обновлено: {lastUpdated.toLocaleTimeString('ru-RU')}
          </span>
        </div>
      </div>
    </div>
  );
};
