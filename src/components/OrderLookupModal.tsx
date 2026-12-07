import React, { useState } from 'react';
import { X, Search, Clock, ArrowRight, ExternalLink } from 'lucide-react';
import { ExchangeOrder, Currency } from '../types/crypto';
import { getStoredOrders, getOrderById } from '../services/orderStorage';
import { formatCryptoAmount } from '../utils/validators';

interface OrderLookupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectOrder: (order: ExchangeOrder) => void;
  currencies: Currency[];
}

export const OrderLookupModal: React.FC<OrderLookupModalProps> = ({
  isOpen,
  onClose,
  onSelectOrder,
  currencies,
}) => {
  const [searchId, setSearchId] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);

  const storedOrders = getStoredOrders();

  if (!isOpen) return null;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchId.trim()) return;

    const found = getOrderById(searchId.trim());
    if (found) {
      onSelectOrder(found);
      onClose();
    } else {
      setSearchError(`Заявка с номером "${searchId}" не найдена. Проверьте правильность ID.`);
    }
  };

  const getStatusBadge = (status: ExchangeOrder['status']) => {
    switch (status) {
      case 'completed':
        return <span className="text-[11px] text-emerald-400 font-medium">Завершена</span>;
      case 'waiting_deposit':
        return <span className="text-[11px] text-amber-400 font-medium">Ожидает оплаты</span>;
      case 'confirming':
      case 'detected':
      case 'exchanging':
      case 'sending':
        return <span className="text-[11px] text-blue-400 font-medium">В обработке</span>;
      default:
        return <span className="text-[11px] text-slate-400 font-medium">{status}</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg bg-[#0D1118] border border-white/[0.09] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white tracking-tight">Поиск и статус заявки</h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search input */}
        <div className="p-5 border-b border-slate-800 space-y-3">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchId}
                onChange={(e) => {
                  setSearchId(e.target.value);
                  setSearchError(null);
                }}
                placeholder="Введите номер заявки (например, KEX-123456)"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-700/80 rounded-xl text-sm text-white placeholder-slate-500 font-mono focus:outline-none focus:border-emerald-500"
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0"
            >
              Найти
            </button>
          </form>

          {searchError && (
            <p className="text-xs text-red-400 mt-1">{searchError}</p>
          )}
        </div>

        {/* Recent Orders List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Недавние заявки на этом устройстве
          </h4>

          {storedOrders.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              У вас пока нет сохраненных заявок на обмен.
            </div>
          ) : (
            storedOrders.map((ord) => {
              const fromCurr = currencies.find((c) => c.id === ord.fromCurrencyId);
              const toCurr = currencies.find((c) => c.id === ord.toCurrencyId);
              return (
                <button
                  key={ord.id}
                  onClick={() => {
                    onSelectOrder(ord);
                    onClose();
                  }}
                  className="w-full p-3.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded-xl transition-all text-left group"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-mono text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                      {ord.id}
                    </span>
                    {getStatusBadge(ord.status)}
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-medium">
                        {formatCryptoAmount(ord.fromAmount)} {fromCurr?.symbol}
                      </span>
                      <ArrowRight className="w-3 h-3 text-slate-500" />
                      <span className="font-mono font-medium text-emerald-400">
                        {formatCryptoAmount(ord.toAmount)} {toCurr?.symbol}
                      </span>
                    </div>

                    <span className="text-[11px] text-slate-500 font-mono">
                      {new Date(ord.createdAt).toLocaleDateString('ru-RU')}
                    </span>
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
