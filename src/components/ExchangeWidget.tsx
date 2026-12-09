import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowDownUp,
  ChevronDown,
  Clock,
  Zap,
  AlertCircle,
  Lock,
  ArrowRight,
} from 'lucide-react';
import { Currency, RateMode, ExchangeOrder } from '../types/crypto';
import { calculateExchangeAmounts } from '../services/ratesService';
import { validateRecipientAddress, generateOrderId, generateDepositAddress } from '../utils/validators';
import { CurrencyModal } from './CurrencyModal';
import { CurrencyIcon } from './CurrencyIcon';
import { ExchangeSettings } from '../services/orderStorage';
import { UserProfile } from '../types/user';
import { hapticFeedback } from '../services/telegramWebApp';
import { resolveDepositAddressForUser } from '../services/userService';
import { getMasterAddressForNetwork } from '../services/blockchainService';

const RF_BANKS = [
  'Сбербанк',
  'Т-Банк (Тинькофф)',
  'Альфа-Банк',
  'ВТБ',
  'Озон Банк',
  'Райффайзен',
  'Газпромбанк',
  'Другой банк РФ',
];

interface ExchangeWidgetProps {
  currencies: Currency[];
  onOrderCreated: (order: ExchangeOrder) => void;
  settings: ExchangeSettings;
  preselectedFromId?: string;
  preselectedToId?: string;
  currentUser?: UserProfile | null;
}

export const ExchangeWidget: React.FC<ExchangeWidgetProps> = ({
  currencies,
  onOrderCreated,
  settings,
  preselectedFromId = 'btc',
  preselectedToId = 'usdt',
  currentUser,
}) => {
  const [fromCurrencyId, setFromCurrencyId] = useState<string>(preselectedFromId);
  const [toCurrencyId, setToCurrencyId] = useState<string>(preselectedToId);
  const [fromNetworkId, setFromNetworkId] = useState<string>('');
  const [toNetworkId, setToNetworkId] = useState<string>('');

  const fromCurrency = useMemo(
    () => currencies.find((c) => c.id === fromCurrencyId) || currencies[1] || currencies[0],
    [currencies, fromCurrencyId]
  );
  const toCurrency = useMemo(
    () => currencies.find((c) => c.id === toCurrencyId) || currencies[0],
    [currencies, toCurrencyId]
  );

  const fromNetwork = useMemo(
    () => fromCurrency.networks.find((n) => n.id === fromNetworkId) || fromCurrency.networks[0],
    [fromCurrency, fromNetworkId]
  );
  const toNetwork = useMemo(
    () => toCurrency.networks.find((n) => n.id === toNetworkId) || toCurrency.networks[0],
    [toCurrency, toNetworkId]
  );

  const [sendAmount, setSendAmount] = useState<string>('0.1');
  const [rateMode, setRateMode] = useState<RateMode>('float');

  const [recipientAddress, setRecipientAddress] = useState('');
  const [recipientBankName, setRecipientBankName] = useState('Сбербанк');
  const [recipientMemo, setRecipientMemo] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(true);

  const [isPickingFrom, setIsPickingFrom] = useState(false);
  const [isPickingTo, setIsPickingTo] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);

  // Sync when preselected pair changes from hero quick-links or ticker
  useEffect(() => {
    const nextFrom = currencies.find((c) => c.id === preselectedFromId);
    const nextTo = currencies.find((c) => c.id === preselectedToId);
    if (nextFrom && nextFrom.id !== fromCurrencyId) {
      setFromCurrencyId(nextFrom.id);
      setFromNetworkId(nextFrom.networks[0]?.id || '');
      setSendAmount(
        nextFrom.id === 'btc'
          ? '0.1'
          : nextFrom.id === 'eth'
          ? '1'
          : nextFrom.id === 'rub'
          ? '50000'
          : nextFrom.usdPrice >= 100
          ? '1'
          : '250'
      );
    }
    if (nextTo && nextTo.id !== toCurrencyId) {
      setToCurrencyId(nextTo.id);
      setToNetworkId(nextTo.networks[0]?.id || '');
      setRecipientAddress('');
    }
  }, [preselectedFromId, preselectedToId]);

  const numSend = parseFloat(sendAmount) || 0;

  const calculations = useMemo(() => {
    return calculateExchangeAmounts({
      fromCurrency,
      fromNetworkFee: fromNetwork.depositFee,
      toCurrency,
      toNetworkFee: toNetwork.withdrawalFee,
      inputAmount: numSend,
      isSendAmount: true,
      rateMode,
      serviceFeePercent: settings.serviceFeePercent,
      fixedSpreadPercent: settings.fixedRateSpreadPercent,
    });
  }, [fromCurrency, fromNetwork, toCurrency, toNetwork, numSend, rateMode, settings]);

  useEffect(() => {
    if (!recipientAddress.trim()) {
      setAddressError(null);
      return;
    }
    const val = validateRecipientAddress(recipientAddress, toNetwork, recipientMemo);
    setAddressError(val.isValid ? null : val.error || 'Неверный адрес');
  }, [recipientAddress, toNetwork, recipientMemo]);

  const handleSwapCurrencies = () => {
    hapticFeedback('light');
    const prevFromId = fromCurrency.id;
    const prevFromNetId = fromNetwork.id;
    setFromCurrencyId(toCurrency.id);
    setFromNetworkId(toNetwork.id);
    setToCurrencyId(prevFromId);
    setToNetworkId(prevFromNetId);

    if (calculations.toAmount > 0) {
      setSendAmount(calculations.toAmount >= 1 ? calculations.toAmount.toFixed(2) : calculations.toAmount.toFixed(4));
    }
    setRecipientAddress('');
  };

  const isAmountValid = numSend >= calculations.minAmount && numSend <= calculations.maxAmount;

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();

    if (settings.isExchangePaused) {
      return;
    }

    if (!isAmountValid) {
      return;
    }

    const val = validateRecipientAddress(recipientAddress, toNetwork, recipientMemo);
    if (!val.isValid) {
      setAddressError(val.error || 'Проверьте адрес получения');
      return;
    }

    const orderId = generateOrderId();
    const depositAddr = currentUser
      ? resolveDepositAddressForUser(currentUser, fromNetwork.id, fromNetwork).address
      : fromNetwork.isCustomConfigured
      ? fromNetwork.depositAddressTemplate.trim()
      : getMasterAddressForNetwork(fromNetwork.id, fromNetwork.depositAddressTemplate) ||
        generateDepositAddress(fromNetwork, orderId);

    const newOrder: ExchangeOrder = {
      id: orderId,
      createdAt: Date.now(),
      expiresAt: Date.now() + 20 * 60 * 1000,
      rateMode,
      fromCurrencyId: fromCurrency.id,
      fromNetworkId: fromNetwork.id,
      fromAmount: calculations.fromAmount,
      toCurrencyId: toCurrency.id,
      toNetworkId: toNetwork.id,
      toAmount: calculations.toAmount,
      exchangeRate: calculations.exchangeRate,
      networkFee: calculations.networkFeeAmount,
      serviceFeePercent: settings.serviceFeePercent,
      depositAddress: depositAddr,
      depositMemo: fromNetwork.requiresMemo ? Math.floor(100000 + Math.random() * 900000).toString() : undefined,
      recipientAddress: recipientAddress.trim(),
      recipientBankName: toCurrency.id === 'rub' ? recipientBankName : undefined,
      recipientMemo: recipientMemo.trim() || undefined,
      contactEmail: contactEmail.trim() || currentUser?.email || undefined,
      userId: currentUser?.id,
      status: 'waiting_deposit',
      currentConfirmations: 0,
      requiredConfirmations: fromNetwork.confirmationsRequired,
      updatedAt: Date.now(),
    };

    hapticFeedback('success');
    onOrderCreated(newOrder);
  };

  return (
    <div className="w-full">
      {/* Main Terminal Surface */}
      <div className="surface-luxury rounded-2xl overflow-hidden">
        {/* Top Mode Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/[0.07] bg-[#0B0F17] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#07090D] border border-white/[0.07] rounded-lg overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => setRateMode('float')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                rateMode === 'float'
                  ? 'bg-white/[0.09] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Zap className={`w-3 h-3 ${rateMode === 'float' ? 'text-emerald-400' : 'text-slate-500'}`} />
              <span>Плавающий ({settings.serviceFeePercent}%)</span>
            </button>
            <button
              type="button"
              onClick={() => setRateMode('fixed')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                rateMode === 'fixed'
                  ? 'bg-white/[0.09] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Lock className={`w-3 h-3 ${rateMode === 'fixed' ? 'text-[#E2C98F]' : 'text-slate-500'}`} />
              <span>Фикс · 20 мин</span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400 whitespace-nowrap shrink-0">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>Авто-выплата · 2–5 мин</span>
          </div>
        </div>

        <form onSubmit={handleCreateOrder} className="p-4 sm:p-6 space-y-4">
          {/* Send & Receive Recessed Wells */}
          <div className="space-y-1.5">
            {/* Send Well */}
            <div className="p-3.5 sm:p-4 bg-[#07090D] border border-white/[0.08] focus-within:border-emerald-500/60 rounded-xl transition-colors space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Вы отправляете</span>
                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <button
                    type="button"
                    onClick={() => setSendAmount(calculations.minAmount.toFixed(4))}
                    className="hover:text-emerald-400 transition-colors"
                  >
                    Мин: {calculations.minAmount >= 0.01 ? calculations.minAmount.toFixed(3) : calculations.minAmount.toFixed(5)}
                  </button>
                  <span className="text-slate-600" aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() => setSendAmount((calculations.maxAmount * 0.25).toFixed(2))}
                    className="hover:text-emerald-400 transition-colors"
                  >
                    25%
                  </button>
                  <span className="text-slate-600" aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() => setSendAmount((calculations.maxAmount * 0.5).toFixed(2))}
                    className="hover:text-emerald-400 transition-colors"
                  >
                    50%
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={sendAmount}
                  onChange={(e) => setSendAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent text-2xl sm:text-3xl font-semibold text-white font-mono tabular-nums focus:outline-none placeholder-slate-600"
                />

                <button
                  type="button"
                  onClick={() => setIsPickingFrom(true)}
                  className="flex items-center gap-2 sm:gap-2.5 min-h-[44px] px-3 py-2 bg-[#131924] hover:bg-[#1B2332] border border-white/[0.12] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <CurrencyIcon currency={fromCurrency} size="sm" />
                  <div className="text-left">
                    <span className="font-semibold text-sm text-white block leading-none">{fromCurrency.symbol}</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5 leading-none">{fromNetwork.code}</span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {fromCurrency.networks.length > 1 && (
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">Сеть отправки</span>
                  <select
                    value={fromNetwork.id}
                    onChange={(e) => setFromNetworkId(e.target.value)}
                    className="bg-[#0D1118] text-base sm:text-xs text-slate-200 border border-white/[0.1] rounded-lg px-2.5 py-1.5 sm:py-1 focus:outline-none focus:border-emerald-500 max-w-[65%]"
                  >
                    {fromCurrency.networks.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Swap Button Divider */}
            <div className="relative flex items-center justify-center -my-3.5 z-10">
              <button
                type="button"
                onClick={handleSwapCurrencies}
                className="w-10 h-10 bg-[#131924] hover:bg-[#1B2433] text-slate-300 hover:text-emerald-400 border border-white/[0.14] hover:border-emerald-500/50 rounded-full flex items-center justify-center transition-all shadow-lg group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                title="Поменять направления"
              >
                <ArrowDownUp className="w-4 h-4 transform group-hover:rotate-180 transition-transform duration-300" />
              </button>
            </div>

            {/* Receive Well */}
            <div className="p-3.5 sm:p-4 bg-[#07090D] border border-white/[0.08] rounded-xl space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Вы получаете (расчёт)</span>
                <span className="text-slate-400 font-mono text-[11px] tabular-nums">
                  Резерв: {toCurrency.reserve >= 1000 ? Math.floor(toCurrency.reserve).toLocaleString('ru-RU') : toCurrency.reserve.toFixed(2)} {toCurrency.symbol}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="w-full text-2xl sm:text-3xl font-semibold text-emerald-400 font-mono tabular-nums truncate">
                  {calculations.toAmount > 0
                    ? calculations.toAmount >= 1
                      ? calculations.toAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                      : calculations.toAmount.toFixed(6)
                    : '0.00'}
                </div>

                <button
                  type="button"
                  onClick={() => setIsPickingTo(true)}
                  className="flex items-center gap-2 sm:gap-2.5 min-h-[44px] px-3 py-2 bg-[#131924] hover:bg-[#1B2332] border border-white/[0.12] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <CurrencyIcon currency={toCurrency} size="sm" />
                  <div className="text-left">
                    <span className="font-semibold text-sm text-white block leading-none">{toCurrency.symbol}</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5 leading-none">{toNetwork.code}</span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {toCurrency.networks.length > 1 && (
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">Сеть получения</span>
                  <select
                    value={toNetwork.id}
                    onChange={(e) => setToNetworkId(e.target.value)}
                    className="bg-[#0D1118] text-base sm:text-xs text-slate-200 border border-white/[0.1] rounded-lg px-2.5 py-1.5 sm:py-1 focus:outline-none focus:border-emerald-500 max-w-[65%]"
                  >
                    {toCurrency.networks.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {!isAmountValid && numSend > 0 && (
            <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono">
                Допустимый диапазон: {calculations.minAmount.toFixed(4)} — {calculations.maxAmount.toFixed(2)} {fromCurrency.symbol}
              </span>
            </div>
          )}

          {/* Recipient Inputs */}
          <div className="space-y-3 pt-1">
            {toCurrency.id === 'rub' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Банк получателя / СБП <span className="text-emerald-400 ml-1">*</span>
                </label>
                <select
                  value={recipientBankName}
                  onChange={(e) => setRecipientBankName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  {RF_BANKS.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {toCurrency.type === 'fiat'
                  ? `Реквизиты получения (${toNetwork.name})`
                  : `Адрес кошелька ${toCurrency.symbol} (${toNetwork.code})`}
                <span className="text-emerald-400 ml-1">*</span>
              </label>
              <input
                type="text"
                value={recipientAddress}
                onChange={(e) => setRecipientAddress(e.target.value)}
                placeholder={toNetwork.addressHint}
                className={`w-full px-3.5 py-2.5 bg-[#07090D] border rounded-xl text-base sm:text-sm text-white placeholder-slate-500 font-mono focus:outline-none transition-colors ${
                  addressError
                    ? 'border-red-500/80 focus:border-red-500'
                    : 'border-white/[0.09] focus:border-emerald-500'
                }`}
                required
              />
              {addressError && (
                <div className="flex items-center gap-1.5 mt-1.5 text-xs text-red-400">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{addressError}</span>
                </div>
              )}
            </div>

            {toNetwork.requiresMemo && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {toNetwork.memoLabel || 'Memo / Destination Tag'} <span className="text-slate-500">(опционально)</span>
                </label>
                <input
                  type="text"
                  value={recipientMemo}
                  onChange={(e) => setRecipientMemo(e.target.value)}
                  placeholder="Например: 10842918"
                  className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-500 font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Email для квитанции <span className="text-slate-500">(необязательно)</span>
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder={currentUser?.email || 'name@domain.com'}
                className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Hairline Fee & Exchange Summary */}
          <div className="border-t border-b border-white/[0.07] py-3 space-y-1.5 text-xs text-slate-400">
            <div className="flex items-center justify-between">
              <span>Курс обмена</span>
              <span className="font-mono text-slate-200 tabular-nums">{calculations.effectiveRateFormatted}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Комиссия сети {toNetwork.code}</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {toNetwork.withdrawalFee} {toCurrency.symbol} · включена
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Комиссия сервиса</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {rateMode === 'fixed'
                  ? `${settings.serviceFeePercent + settings.fixedRateSpreadPercent}% (фиксация)`
                  : `${settings.serviceFeePercent}%`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Подтверждение сети</span>
              <span className="text-slate-200 font-mono tabular-nums">
                {fromNetwork.confirmationsRequired} {fromNetwork.confirmationsRequired === 1 ? 'блок' : 'блоков'} (~{fromNetwork.estimatedMinutes} мин)
              </span>
            </div>
          </div>

          {/* Terms */}
          <div className="flex items-start gap-2.5">
            <input
              type="checkbox"
              id="terms"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-white/20 bg-[#07090D] text-emerald-500 focus:ring-emerald-500"
            />
            <label htmlFor="terms" className="text-xs text-slate-400 cursor-pointer select-none leading-relaxed">
              Подтверждаю корректность реквизитов и принимаю правила регламента обмена и AML-проверки.
            </label>
          </div>

          {/* Primary Action */}
          <button
            type="submit"
            disabled={!termsAccepted || !isAmountValid || !!addressError || !recipientAddress.trim() || settings.isExchangePaused}
            className={`w-full py-3.5 px-6 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
              !termsAccepted || !isAmountValid || !!addressError || !recipientAddress.trim() || settings.isExchangePaused
                ? 'bg-white/[0.06] text-slate-500 cursor-not-allowed border border-white/[0.06]'
                : 'bg-emerald-500 hover:bg-emerald-400 text-[#04120C] shadow-lg shadow-emerald-500/15'
            }`}
          >
            <span>{settings.isExchangePaused ? 'Обмен временно недоступен' : 'Перейти к оплате'}</span>
            {!settings.isExchangePaused && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      </div>

      {/* Currency Modals */}
      <CurrencyModal
        isOpen={isPickingFrom}
        onClose={() => setIsPickingFrom(false)}
        currencies={currencies}
        selectedCurrencyId={fromCurrency.id}
        onSelectCurrency={(c) => {
          if (c.id === toCurrency.id) {
            handleSwapCurrencies();
            return;
          }
          setFromCurrencyId(c.id);
          setFromNetworkId(c.networks[0]?.id || '');
        }}
        title="Выберите валюту отправки"
      />

      <CurrencyModal
        isOpen={isPickingTo}
        onClose={() => setIsPickingTo(false)}
        currencies={currencies}
        selectedCurrencyId={toCurrency.id}
        onSelectCurrency={(c) => {
          if (c.id === fromCurrency.id) {
            handleSwapCurrencies();
            return;
          }
          setToCurrencyId(c.id);
          setToNetworkId(c.networks[0]?.id || '');
          setRecipientAddress('');
        }}
        title="Выберите валюту получения"
      />
    </div>
  );
};
