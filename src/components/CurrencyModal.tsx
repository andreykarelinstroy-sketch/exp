import React, { useState, useMemo, useEffect } from 'react';
import { X, Search, Coins, Banknote, Sparkles } from 'lucide-react';
import { Currency } from '../types/crypto';
import { CurrencyIcon } from './CurrencyIcon';

interface CurrencyModalProps {
  isOpen: boolean;
  onClose: () => void;
  currencies: Currency[];
  selectedCurrencyId: string;
  onSelectCurrency: (currency: Currency) => void;
  title: string;
}

export const CurrencyModal: React.FC<CurrencyModalProps> = ({
  isOpen,
  onClose,
  currencies,
  selectedCurrencyId,
  onSelectCurrency,
  title,
}) => {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'crypto' | 'fiat' | 'popular'>('all');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredCurrencies = useMemo(() => {
    return currencies.filter((c) => {
      // Type filter
      if (filterType === 'crypto' && c.type !== 'crypto') return false;
      if (filterType === 'fiat' && c.type !== 'fiat') return false;
      if (filterType === 'popular' && !c.popular) return false;

      // Search query
      if (!search.trim()) return true;
      const q = search.toLowerCase().trim();
      const matchSymbol = c.symbol.toLowerCase().includes(q);
      const matchName = c.name.toLowerCase().includes(q);
      const matchNetwork = c.networks.some((n) =>
        n.name.toLowerCase().includes(q) || n.code.toLowerCase().includes(q)
      );
      return matchSymbol || matchName || matchNetwork;
    });
  }, [currencies, search, filterType]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md surface-luxury rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col max-h-[88dvh] sm:max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mt-2.5 shrink-0" />

        {/* Header */}
        <div className="px-5 py-3.5 sm:py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-semibold text-white tracking-tight">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Закрыть выбор валюты"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Input */}
        <div className="p-4 border-b border-slate-800/80">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию, тикеру или банку..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-700/80 rounded-xl text-base sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
            />
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 mt-3 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filterType === 'all'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              Все ({currencies.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('popular')}
              className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                filterType === 'popular'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Популярные</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterType('crypto')}
              className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                filterType === 'crypto'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Coins className="w-3 h-3" />
              <span>Крипто</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterType('fiat')}
              className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                filterType === 'fiat'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Banknote className="w-3 h-3" />
              <span>Банки РФ / Фиат</span>
            </button>
          </div>
        </div>

        {/* Currency List */}
        <div className="overflow-y-auto flex-1 p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-1 divide-y divide-slate-800/40">
          {filteredCurrencies.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">
              Валюта или банк по запросу &quot;{search}&quot; не найдены.
            </div>
          ) : (
            filteredCurrencies.map((c) => {
              const isSelected = c.id === selectedCurrencyId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectCurrency(c);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between p-3 min-h-[56px] rounded-xl transition-all text-left ${
                    isSelected
                      ? 'bg-emerald-500/10 border border-emerald-500/40'
                      : 'hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CurrencyIcon currency={c} size="lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white text-sm">{c.symbol}</span>
                        {c.type === 'fiat' && (
                          <span className="text-[10px] text-blue-400 font-medium">Банки РФ</span>
                        )}
                        <span className="text-xs text-slate-400 truncate max-w-[130px] sm:max-w-[180px]">
                          {c.name}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {c.networks.length} {c.networks.length === 1 ? 'сеть' : 'сети/способа'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 ml-2">
                    <div className="font-mono text-xs font-medium text-slate-200 tabular-nums">
                      {c.type === 'fiat'
                        ? `${c.symbol === 'RUB' ? (1 / c.usdPrice).toFixed(1) + ' ₽/$' : c.symbol}`
                        : `$${c.usdPrice >= 1 ? c.usdPrice.toLocaleString('en-US', { maximumFractionDigits: 2 }) : c.usdPrice.toFixed(4)}`}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                      Резерв: {c.reserve >= 1000 ? Math.floor(c.reserve).toLocaleString('ru-RU') : c.reserve.toFixed(2)}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
