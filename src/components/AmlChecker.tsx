import React, { useState } from 'react';
import { ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2, Search, ArrowRight, Info } from 'lucide-react';
import { performAmlCheck } from '../utils/validators';
import { AmlCheckResult } from '../types/crypto';
import amlCrystalPrismImg from '../assets/images/aml_crystal_prism_1796639389569.jpg';

export const AmlChecker: React.FC = () => {
  const [address, setAddress] = useState('');
  const [network, setNetwork] = useState('TRON (TRC-20)');
  const [isScanning, setIsScanning] = useState(false);
  const [result, setResult] = useState<AmlCheckResult | null>(null);

  const sampleAddresses = [
    { label: 'Чистый кошелек (USDT TRC20)', addr: 'TLx9B28zQ9xWpX8qG7L2m8vN3b7Z5a4C1x', net: 'TRON (TRC-20)' },
    { label: 'Bitcoin SegWit', addr: 'bc1q9v0z58w2p87e9y4m7u2l3c6j5k8x0f1g4h9d7w', net: 'Bitcoin (BTC)' },
    { label: 'Рискованный адрес (DEX/Mixer)', addr: '0x8576aCC5C05D6CeFb8807206497B9C180b555812', net: 'Ethereum (ERC-20)' },
  ];

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.trim()) return;

    setIsScanning(true);
    setResult(null);

    setTimeout(() => {
      const checkRes = performAmlCheck(address, network);
      setResult(checkRes);
      setIsScanning(false);
    }, 1200);
  };

  const getScoreColor = (score: number) => {
    if (score < 20) return 'text-emerald-400 border-emerald-500 bg-emerald-500/10';
    if (score < 40) return 'text-cyan-400 border-cyan-500 bg-cyan-500/10';
    if (score < 70) return 'text-amber-400 border-amber-500 bg-amber-500/10';
    return 'text-red-400 border-red-500 bg-red-500/10';
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Editorial Visual Split Header */}
      <div className="surface-luxury rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-2.5">
          <p className="text-xs font-medium text-emerald-400 tracking-wide">
            On-Chain Risk Intelligence · Санкционный скрининг
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight leading-snug text-balance">
            Экспресс-проверка AML кошелька
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Проверьте адрес криптовалюты на связь с санкциями, миксерами и высокорисковыми платформами до проведения обмена.
          </p>
        </div>

        <div className="md:col-span-5 relative min-h-[160px] md:min-h-full bg-[#07090D]">
          <img
            src={amlCrystalPrismImg}
            alt="Оптическая призма AML-проверки блокчейн-адресов KryptonEX"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="hidden md:block absolute inset-0 bg-gradient-to-r from-[#0F131C] via-[#0F131C]/25 to-transparent pointer-events-none" />
          <div className="md:hidden absolute inset-0 bg-gradient-to-t from-[#0F131C] via-transparent to-transparent pointer-events-none" />
        </div>
      </div>

      {/* Input Box */}
      <div className="bg-[#0D1118] border border-white/[0.08] rounded-2xl p-4 sm:p-6 shadow-2xl">
        <form onSubmit={handleScan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Адрес криптовалютного кошелька:
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Вставьте адрес (BTC, ETH, TRON, SOL, TON)..."
                  className="w-full pl-10 pr-4 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-500 font-mono focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Сеть блокчейна:
              </label>
              <select
                value={network}
                onChange={(e) => setNetwork(e.target.value)}
                className="w-full py-2.5 px-3 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="TRON (TRC-20)">TRON (TRC-20)</option>
                <option value="Bitcoin (BTC)">Bitcoin (BTC)</option>
                <option value="Ethereum (ERC-20)">Ethereum (ERC-20)</option>
                <option value="Solana (SOL)">Solana (SOL)</option>
                <option value="TON (The Open Network)">TON (The Open Network)</option>
              </select>
            </div>
          </div>

          {/* Quick presets */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-slate-400">Примеры:</span>
            {sampleAddresses.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setAddress(s.addr);
                  setNetwork(s.net);
                }}
                className="px-2.5 py-1 text-[11px] bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white rounded-lg transition-colors border border-white/[0.07]"
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={isScanning || !address.trim()}
            className="w-full py-3 px-6 bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/[0.06] disabled:text-slate-500 text-[#04120C] font-bold rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
          >
            {isScanning ? (
              <span>Анализ связей в блокчейне...</span>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Запустить AML-анализ</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Results Card */}
      {result && (
        <div className="bg-[#0D1118] border border-white/[0.08] rounded-2xl p-6 shadow-2xl space-y-6 animate-in fade-in duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
            <div>
              <span className="text-xs text-slate-400">Результат скоринга адреса:</span>
              <div className="font-mono text-sm text-slate-200 mt-0.5 break-all">
                {result.address}
              </div>
              <div className="text-xs text-slate-400 mt-1">Сеть: {result.network}</div>
            </div>

            {/* Score Badge */}
            <div
              className={`px-4 py-3 rounded-2xl border flex items-center gap-3 shrink-0 ${getScoreColor(
                result.riskScore
              )}`}
            >
              <div className="text-2xl font-bold font-mono tabular-nums">
                {result.riskScore}%
              </div>
              <div className="text-xs">
                <div className="font-semibold uppercase">
                  {result.riskLevel === 'clean'
                    ? 'Чистый адрес'
                    : result.riskLevel === 'low'
                    ? 'Низкий риск'
                    : result.riskLevel === 'medium'
                    ? 'Средний риск'
                    : 'Высокий риск'}
                </div>
                <div className="text-[10px] opacity-80">Общий показатель риска</div>
              </div>
            </div>
          </div>

          {/* Signals Breakdown */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Детализация проверенных факторов (Chainalysis / AMLBot):
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {result.signals.map((sig, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">{sig.category}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                        sig.risk === 'safe'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : sig.risk === 'low'
                          ? 'bg-cyan-500/10 text-cyan-400'
                          : sig.risk === 'medium'
                          ? 'bg-amber-500/10 text-amber-400'
                          : 'bg-red-500/10 text-red-400'
                      }`}
                    >
                      {sig.risk === 'safe' ? 'Безопасно' : `${sig.risk.toUpperCase()}`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{sig.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl flex items-start gap-2 text-xs text-slate-400">
            <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              KryptonEX автоматически принимает средства с показателем риска до 50%. Адреса с риском выше 75%
              могут быть временно заморожены для ручной проверки комплаенс-офицером в соответствии с директивами FATF.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
