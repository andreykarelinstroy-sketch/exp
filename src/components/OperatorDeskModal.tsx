import React, { useState } from 'react';
import {
  X,
  Settings,
  ListOrdered,
  Sliders,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  ArrowRight,
} from 'lucide-react';
import { ExchangeOrder, Currency } from '../types/crypto';
import {
  getStoredOrders,
  saveOrder,
  advanceOrderStep,
  updateOrderStatus,
  saveAllOrders,
  ExchangeSettings,
  updateExchangeSettings,
} from '../services/orderStorage';
import { generateOrderId, generateDepositAddress, formatCryptoAmount } from '../utils/validators';

interface OperatorDeskModalProps {
  isOpen: boolean;
  onClose: () => void;
  currencies: Currency[];
  settings: ExchangeSettings;
  onSettingsChange: (settings: ExchangeSettings) => void;
  onOrderSelected: (order: ExchangeOrder) => void;
}

export const OperatorDeskModal: React.FC<OperatorDeskModalProps> = ({
  isOpen,
  onClose,
  currencies,
  settings,
  onSettingsChange,
  onOrderSelected,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'orders' | 'settings'>('orders');
  const [orders, setOrders] = useState<ExchangeOrder[]>(() => getStoredOrders());
  const [serviceFee, setServiceFee] = useState(settings.serviceFeePercent);
  const [fixedSpread, setFixedSpread] = useState(settings.fixedRateSpreadPercent);
  const [isPaused, setIsPaused] = useState(settings.isExchangePaused);

  if (!isOpen) return null;

  const refreshOrdersList = () => {
    setOrders(getStoredOrders());
  };

  const handleAdvance = (orderId: string) => {
    const updated = advanceOrderStep(orderId);
    if (updated) {
      refreshOrdersList();
      onOrderSelected(updated);
    }
  };

  const handleCancel = (orderId: string) => {
    const updated = updateOrderStatus(orderId, 'cancelled');
    if (updated) {
      refreshOrdersList();
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = updateExchangeSettings({
      serviceFeePercent: serviceFee,
      fixedRateSpreadPercent: fixedSpread,
      isExchangePaused: isPaused,
    });
    onSettingsChange(updated);
  };

  const handleCreateMockOrder = () => {
    const id = generateOrderId();
    const btc = currencies.find((c) => c.id === 'btc') || currencies[1];
    const usdt = currencies.find((c) => c.id === 'usdt') || currencies[0];
    const btcNet = btc.networks[0];
    const usdtNet = usdt.networks[0];

    const mock: ExchangeOrder = {
      id,
      createdAt: Date.now(),
      expiresAt: Date.now() + 20 * 60 * 1000,
      rateMode: 'float',
      fromCurrencyId: 'btc',
      fromNetworkId: btcNet.id,
      fromAmount: 0.15,
      toCurrencyId: 'usdt',
      toNetworkId: usdtNet.id,
      toAmount: 0.15 * btc.usdPrice * 0.992,
      exchangeRate: btc.usdPrice * 0.992,
      networkFee: 1.5,
      serviceFeePercent: settings.serviceFeePercent,
      depositAddress: generateDepositAddress(btcNet, id),
      recipientAddress: 'TLx9B28zQ9xWpX8qG7L2m8vN3b7Z5a4C1x',
      status: 'waiting_deposit',
      currentConfirmations: 0,
      requiredConfirmations: btcNet.confirmationsRequired,
      updatedAt: Date.now(),
    };

    saveOrder(mock);
    refreshOrdersList();
    onOrderSelected(mock);
  };

  const handleClearOrders = () => {
    if (confirm('Очистить всю историю заявок?')) {
      saveAllOrders([]);
      refreshOrdersList();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-4xl bg-[#0D1118] border border-white/[0.09] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Консоль оператора обменника
              </h3>
              <p className="text-xs text-slate-400">
                Управление входящими транзакциями, курсовыми спредами и шлюзами
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub Navigation */}
        <div className="px-6 py-2.5 bg-slate-900/60 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveSubTab('orders')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                activeSubTab === 'orders'
                  ? 'bg-slate-800 text-emerald-400 border border-slate-700'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5" />
              <span>Очередь заявок ({orders.length})</span>
            </button>

            <button
              onClick={() => setActiveSubTab('settings')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                activeSubTab === 'settings'
                  ? 'bg-slate-800 text-emerald-400 border border-slate-700'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Настройки и комиссии</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCreateMockOrder}
              className="px-2.5 py-1 text-xs font-medium text-emerald-300 bg-emerald-950/40 border border-emerald-800/60 rounded-lg hover:bg-emerald-900/60 transition-colors flex items-center gap-1"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Создать тест-заявку</span>
            </button>

            {orders.length > 0 && (
              <button
                onClick={handleClearOrders}
                className="px-2 py-1 text-xs text-slate-400 hover:text-red-400 transition-colors"
                title="Очистить список"
              >
                Очистить
              </button>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {activeSubTab === 'orders' ? (
            orders.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm text-slate-400">
                  Активных или архивных заявок в базе данных пока нет.
                </p>
                <button
                  onClick={handleCreateMockOrder}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs transition-colors"
                >
                  Сгенерировать тестовую заявку для проверки
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((ord) => {
                  const fromC = currencies.find((c) => c.id === ord.fromCurrencyId);
                  const toC = currencies.find((c) => c.id === ord.toCurrencyId);

                  return (
                    <div
                      key={ord.id}
                      className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">{ord.id}</span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-md uppercase ${
                              ord.status === 'completed'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : ord.status === 'waiting_deposit'
                                ? 'bg-amber-500/20 text-amber-300'
                                : ord.status === 'cancelled'
                                ? 'bg-red-500/20 text-red-400'
                                : 'bg-blue-500/20 text-blue-300'
                            }`}
                          >
                            {ord.status}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">
                            {new Date(ord.createdAt).toLocaleTimeString('ru-RU')}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-300">
                          <span className="font-mono font-medium">
                            {formatCryptoAmount(ord.fromAmount)} {fromC?.symbol}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                          <span className="font-mono font-medium text-emerald-400">
                            {formatCryptoAmount(ord.toAmount)} {toC?.symbol}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-400 font-mono text-[11px] truncate max-w-[200px]">
                            {ord.recipientAddress}
                          </span>
                        </div>
                      </div>

                      {/* Operator Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            onOrderSelected(ord);
                            onClose();
                          }}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors border border-slate-700"
                        >
                          Открыть
                        </button>

                        {ord.status !== 'completed' && ord.status !== 'cancelled' && (
                          <button
                            onClick={() => handleAdvance(ord.id)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded-lg text-xs transition-colors flex items-center gap-1"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Шаг вперед</span>
                          </button>
                        )}

                        {ord.status !== 'completed' && ord.status !== 'cancelled' && (
                          <button
                            onClick={() => handleCancel(ord.id)}
                            className="px-2.5 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-lg text-xs transition-colors"
                          >
                            Отменить
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* Settings Form */
            <form onSubmit={handleSaveSettings} className="space-y-5 max-w-lg">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Базовая комиссия обменника (%):
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="0.1"
                    max="3.0"
                    step="0.1"
                    value={serviceFee}
                    onChange={(e) => setServiceFee(parseFloat(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                  <span className="font-mono text-sm font-bold text-emerald-400 w-12 text-right">
                    {serviceFee}%
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">
                  Стандартный спред для плавающего курса
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Надбавка за фиксацию курса (%):
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="0.5"
                    max="3.0"
                    step="0.1"
                    value={fixedSpread}
                    onChange={(e) => setFixedSpread(parseFloat(e.target.value))}
                    className="w-full accent-cyan-500"
                  />
                  <span className="font-mono text-sm font-bold text-cyan-400 w-12 text-right">
                    {fixedSpread}%
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">
                  Хеджирует волатильность при фиксации на 20 минут
                </span>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-3 p-3 bg-slate-900 border border-slate-800 rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPaused}
                    onChange={(e) => setIsPaused(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">
                      Приостановить прием новых заявок
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Включает баннер технического обслуживания и блокирует создание новых обменов
                    </span>
                  </div>
                </label>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs transition-colors"
              >
                Сохранить настройки
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
