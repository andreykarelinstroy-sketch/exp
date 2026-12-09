import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Copy,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
  Receipt,
  RotateCcw,
  Play,
  Send,
} from 'lucide-react';
import { ExchangeOrder, Currency } from '../types/crypto';
import { advanceOrderStep } from '../services/orderStorage';
import { formatCryptoAmount } from '../utils/validators';
import { hapticFeedback } from '../services/telegramWebApp';
import { playSound } from '../services/soundService';
import { notifyTelegramAdmin } from '../services/telegramNotifyService';

interface OrderProcessingViewProps {
  order: ExchangeOrder;
  currencies: Currency[];
  onOrderUpdated: (updated: ExchangeOrder) => void;
  onNewExchange: () => void;
}

export const OrderProcessingView: React.FC<OrderProcessingViewProps> = ({
  order,
  currencies,
  onOrderUpdated,
  onNewExchange,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedItem, setCopiedItem] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [isAutoSimulating, setIsAutoSimulating] = useState<boolean>(false);

  const fromCurr = currencies.find((c) => c.id === order.fromCurrencyId);
  const toCurr = currencies.find((c) => c.id === order.toCurrencyId);
  const fromNet = fromCurr?.networks.find((n) => n.id === order.fromNetworkId);
  const toNet = toCurr?.networks.find((n) => n.id === order.toNetworkId);

  // Generate QR Code
  useEffect(() => {
    if (order.depositAddress) {
      QRCode.toDataURL(order.depositAddress, {
        width: 240,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error('Failed to generate QR', err));
    }
  }, [order.depositAddress]);

  // Expiration countdown
  useEffect(() => {
    const updateCountdown = () => {
      const remaining = Math.max(0, Math.floor((order.expiresAt - Date.now()) / 1000));
      setTimeLeft(remaining);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [order.expiresAt]);

  // Auto simulation handler
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isAutoSimulating && order.status !== 'completed' && order.status !== 'expired') {
      timer = setTimeout(() => {
        const next = advanceOrderStep(order.id);
        if (next) {
          onOrderUpdated(next);
          if (next.status === 'completed') {
            setIsAutoSimulating(false);
          }
        }
      }, 2500);
    }
    return () => clearTimeout(timer);
  }, [isAutoSimulating, order.status, order.id, onOrderUpdated]);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    hapticFeedback('light');
    setCopiedItem(label);
    setTimeout(() => setCopiedItem(null), 2000);
  };

  const handleManualAdvance = () => {
    const wasWaitingDeposit = order.status === 'waiting_deposit';
    const updated = advanceOrderStep(order.id);
    if (updated) {
      if (wasWaitingDeposit) {
        playSound('outgoing');
        void notifyTelegramAdmin('order_paid', {
          orderId: order.id,
          fromAmount: order.fromAmount,
          fromSymbol: fromCurr?.symbol || order.fromCurrencyId.toUpperCase(),
          toSymbol: toCurr?.symbol || order.toCurrencyId.toUpperCase(),
        });
      }
      onOrderUpdated(updated);
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const steps = [
    {
      id: 'waiting_deposit',
      title: 'Ожидание депозита',
      desc: 'Ожидаем поступления средств от пользователя',
      active: order.status === 'waiting_deposit',
      done: ['detected', 'confirming', 'exchanging', 'sending', 'completed'].includes(order.status),
    },
    {
      id: 'confirming',
      title: 'Подтверждение сети',
      desc:
        order.status === 'confirming'
          ? `Получено ${order.currentConfirmations} из ${order.requiredConfirmations} подтверждений`
          : `${order.requiredConfirmations} подтверждений сети`,
      active: order.status === 'detected' || order.status === 'confirming',
      done: ['exchanging', 'sending', 'completed'].includes(order.status),
    },
    {
      id: 'exchanging',
      title: 'Обмен валюты',
      desc: 'Автоматическая конвертация по курсу',
      active: order.status === 'exchanging',
      done: ['sending', 'completed'].includes(order.status),
    },
    {
      id: 'sending',
      title: 'Выплата получателю',
      desc: 'Перевод средств на указанные реквизиты',
      active: order.status === 'sending',
      done: order.status === 'completed',
    },
  ];

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      {/* Top Banner / Status Overview */}
      <div className="bg-[#0D1118] border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Заявка на обмен:</span>
              <span className="font-mono text-base font-bold text-white tracking-wider">
                {order.id}
              </span>
              <button
                onClick={() => copyToClipboard(order.id, 'id')}
                className="text-slate-400 hover:text-emerald-400 transition-colors p-1"
                title="Скопировать номер заявки"
              >
                {copiedItem === 'id' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Создана {new Date(order.createdAt).toLocaleString('ru-RU')} ·{' '}
              {order.rateMode === 'fixed' ? 'Фиксированный курс' : 'Плавающий курс'}
            </div>
          </div>

          {/* Expiration or Status */}
          {order.status === 'waiting_deposit' ? (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-300 text-xs font-mono">
              <Clock className="w-4 h-4 shrink-0 animate-pulse text-amber-400" />
              <span>Осталось для оплаты: {formatSeconds(timeLeft)}</span>
            </div>
          ) : order.status === 'completed' ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>Успешно завершена</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-300 text-xs font-mono">
              <RefreshCw className="w-4 h-4 shrink-0 animate-spin text-blue-400" />
              <span>Обработка транзакции...</span>
            </div>
          )}
        </div>

        {/* Amount Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5">
          <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-xl">
            <span className="text-xs text-slate-400">Сумма к отправке:</span>
            <div className="font-mono text-lg font-bold text-white mt-0.5">
              {formatCryptoAmount(order.fromAmount)} {fromCurr?.symbol}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Сеть: {fromNet?.name || order.fromNetworkId}
            </div>
          </div>

          <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-xl">
            <span className="text-xs text-slate-400">Сумма к получению:</span>
            <div className="font-mono text-lg font-bold text-emerald-400 mt-0.5">
              ≈ {formatCryptoAmount(order.toAmount)} {toCurr?.symbol}
            </div>
            <div className="text-xs text-slate-400 mt-0.5 truncate">
              На:{' '}
              {order.recipientBankName ? `${order.recipientBankName} · ` : ''}
              {order.recipientAddress}
            </div>
          </div>
        </div>
      </div>

      {/* Progress Timeline */}
      <div className="bg-[#0D1118] border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl">
        <h4 className="text-sm font-semibold text-white mb-4">Статус исполнения заявки</h4>
        <div className="space-y-4">
          {steps.map((step, idx) => (
            <div key={step.id} className="flex items-start gap-3.5 relative">
              {/* Connector line */}
              {idx < steps.length - 1 && (
                <div
                  className={`absolute left-[15px] top-7 bottom-0 w-0.5 -mb-4 ${
                    step.done ? 'bg-emerald-500' : 'bg-slate-800'
                  }`}
                />
              )}

              {/* Status icon */}
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold transition-all z-10 ${
                  step.done
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : step.active
                    ? 'bg-emerald-500/20 text-emerald-400 border-2 border-emerald-500 animate-pulse'
                    : 'bg-slate-800 text-slate-500 border border-slate-700'
                }`}
              >
                {step.done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
              </div>

              {/* Text */}
              <div className="flex-1 pb-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-sm font-medium ${
                      step.active ? 'text-emerald-400' : step.done ? 'text-white' : 'text-slate-400'
                    }`}
                  >
                    {step.title}
                  </span>
                  {step.active && (
                    <span className="text-[11px] text-emerald-400 font-mono animate-pulse">
                      В процессе...
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Deposit Instructions (When waiting deposit) */}
      {order.status === 'waiting_deposit' && (
        <div className="bg-[#0D1118] border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold text-white">Инструкция по оплате</h4>
          </div>

          <div className="flex flex-col md:flex-row items-center gap-6 p-4 bg-slate-900/90 border border-slate-800 rounded-xl">
            {/* QR Code */}
            {qrDataUrl && (
              <div className="p-2.5 bg-white rounded-xl shadow-lg shrink-0">
                <img
                  src={qrDataUrl}
                  alt="QR-код адреса депозита"
                  className="w-36 h-36"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}

            {/* Address & Amount copy boxes */}
            <div className="flex-1 space-y-3 w-full">
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Адрес для внесения депозита ({fromNet?.name}):
                </label>
                <div className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
                  <span className="font-mono text-xs text-emerald-400 break-all select-all flex-1">
                    {order.depositAddress}
                  </span>
                  <button
                    onClick={() => copyToClipboard(order.depositAddress, 'addr')}
                    className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors shrink-0"
                    title="Скопировать адрес"
                  >
                    {copiedItem === 'addr' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Точная сумма депозита:</label>
                <div className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
                  <span className="font-mono text-sm font-bold text-white flex-1">
                    {order.fromAmount} {fromCurr?.symbol}
                  </span>
                  <button
                    onClick={() => copyToClipboard(order.fromAmount.toString(), 'amount')}
                    className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors shrink-0"
                    title="Скопировать сумму"
                  >
                    {copiedItem === 'amount' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {order.depositMemo && (
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Обязательный комментарий (Memo / Tag):
                  </label>
                  <div className="flex items-center gap-2 p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
                    <span className="font-mono text-xs font-bold text-amber-400 flex-1">
                      {order.depositMemo}
                    </span>
                    <button
                      onClick={() => copyToClipboard(order.depositMemo!, 'memo')}
                      className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors shrink-0"
                      title="Скопировать Memo"
                    >
                      {copiedItem === 'memo' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs text-slate-400">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Отправляйте средства только через сеть <strong className="text-slate-200">{fromNet?.name}</strong>.
              Отправка через другую сеть может привести к необратимой потере средств.
            </span>
          </div>

          {/* Test Simulation Controls so the user can easily verify and test the exchange without spending real crypto */}
          <div className="p-4 bg-emerald-950/20 border border-emerald-800/40 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-emerald-400">
                  Демонстрация работы блокчейна
                </span>
                <p className="text-[11px] text-slate-400">
                  Вы можете запустить симуляцию депозита, чтобы проверить прохождение всех этапов в реальном времени
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={handleManualAdvance}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Я отправил депозит (Шаг вперед)</span>
              </button>

              <button
                onClick={() => setIsAutoSimulating(!isAutoSimulating)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 border ${
                  isAutoSimulating
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isAutoSimulating ? 'Остановить авто-симуляцию' : 'Авто-обработка (5 сек)'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Completed State Details */}
      {order.status === 'completed' && (
        <div className="bg-emerald-950/20 border border-emerald-800/50 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white">Средства успешно выплачены!</h4>
              <p className="text-xs text-slate-300">
                Транзакция отправлена в сеть получателя и подтверждена шлюзом обмена
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-900/90 border border-slate-800 rounded-xl space-y-2.5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <span className="text-slate-400">Хэш исходящей транзакции (Payout TXID):</span>
              <span className="font-mono text-emerald-400 break-all sm:truncate sm:max-w-xs">
                {order.payoutTxHash || '0x7b4a2f8190c7d6e4a2...'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <span className="text-slate-400">Получатель:</span>
              <span className="font-mono text-slate-200 break-all sm:truncate sm:max-w-xs">{order.recipientAddress}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Финальная сумма выплаты:</span>
              <span className="font-mono font-bold text-emerald-400">
                {formatCryptoAmount(order.toAmount)} {toCurr?.symbol}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => window.print()}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 border border-slate-700"
            >
              <Receipt className="w-3.5 h-3.5 text-slate-400" />
              <span>Печать / Сохранить чек</span>
            </button>
            <button
              onClick={onNewExchange}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg text-xs transition-colors flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Создать новый обмен</span>
            </button>
          </div>
        </div>
      )}

      {/* In-flight Step Advance Button (if order is in confirming, exchanging, sending) */}
      {order.status !== 'waiting_deposit' && order.status !== 'completed' && (
        <div className="flex items-center justify-between p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400">
            Ожидание подтверждения шлюза... Вы можете ускорить этап вручную:
          </span>
          <button
            onClick={handleManualAdvance}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>Продвинуть этап</span>
          </button>
        </div>
      )}

      {/* Back button */}
      <div className="text-center pt-2">
        <button
          onClick={onNewExchange}
          className="text-xs text-slate-400 hover:text-white transition-colors"
        >
          ← Вернуться к форме обмена
        </button>
      </div>
    </div>
  );
};
