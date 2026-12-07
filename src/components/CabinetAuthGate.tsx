import React, { useState } from 'react';
import { Eye, EyeOff, Lock, UserCheck, ShieldCheck, ArrowRight, CheckCircle2, FileText, X } from 'lucide-react';
import { UserProfile } from '../types/user';
import {
  registerUserWithCredentials,
  loginUserWithCredentials,
  getAllUsers,
  setCurrentUser,
} from '../services/userService';

interface CabinetAuthGateProps {
  onAuthenticated: (user: UserProfile) => void;
}

export const CabinetAuthGate: React.FC<CabinetAuthGateProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('register');

  // Login state
  const [loginInput, setLoginInput] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Register state
  const [regLogin, setRegLogin] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirmPass, setShowRegConfirmPass] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isTermsOpen, setIsTermsOpen] = useState(false);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = loginUserWithCredentials(loginInput, loginPassword);
    if (!res.success || !res.user) {
      setError(res.error || 'Ошибка входа');
      return;
    }
    onAuthenticated(res.user);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = registerUserWithCredentials({
      login: regLogin,
      password: regPassword,
      confirmPassword: regConfirmPassword,
      acceptedTerms,
    });
    if (!res.success || !res.user) {
      setError(res.error || 'Ошибка регистрации');
      return;
    }
    onAuthenticated(res.user);
  };

  const handleDemoQuickLogin = (user: UserProfile) => {
    setCurrentUser(user);
    onAuthenticated(user);
  };

  const passwordsMatch = regPassword.length > 0 && regPassword === regConfirmPassword;
  const demoUsers = getAllUsers().slice(0, 3);

  return (
    <div className="w-full max-w-5xl mx-auto">
      <div className="surface-luxury rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Brand & Security Column */}
        <div className="lg:col-span-5 p-7 sm:p-9 bg-[#080B10] border-b lg:border-b-0 lg:border-r border-white/[0.07] flex flex-col justify-between space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-[#E2C98F] tracking-wide">
              Личный кабинет · Private Client Desk
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight leading-snug text-balance">
              Доступ к балансам, депозитам и истории сделок
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Создайте аккаунт за 15 секунд без подтверждения по почте. После регистрации вы сможете запрашивать персональные реквизиты у оператора, пополнять счёт и отслеживать статус выводов.
            </p>
          </div>

          <div className="space-y-3 border-t border-white/[0.07] pt-6 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Персональные адреса для пополнения выдаются и проверяются оператором</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Единая история крипто-депозитов, обменов и выводов на карты РФ</span>
            </div>
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-[#E2C98F] shrink-0 mt-0.5" />
              <span>Прямой чат с поддержкой и защита сделок при спорных ситуациях</span>
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-between space-y-6">
          <div className="space-y-6">
            {/* Segmented Switch */}
            <div className="flex items-center gap-1 p-1 bg-[#07090D] border border-white/[0.08] rounded-xl max-w-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'register'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Регистрация
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'login'
                    ? 'bg-white/[0.09] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Вход в кабинет
              </button>
            </div>

            {error && (
              <div className="p-3.5 bg-red-950/40 border border-red-500/35 rounded-xl text-xs text-red-300">
                {error}
              </div>
            )}

            {mode === 'register' ? (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Логин
                  </label>
                  <input
                    type="text"
                    value={regLogin}
                    onChange={(e) => setRegLogin(e.target.value)}
                    placeholder="Например: karelinstroy"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    required
                  />
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    Минимум 3 символа: латинские буквы, цифры, точка или подчёркивание
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Пароль
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPass ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Минимум 6 символов"
                        autoComplete="new-password"
                        className="w-full pl-3.5 pr-10 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPass(!showRegPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        aria-label="Показать или скрыть пароль"
                      >
                        {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Повторите пароль
                    </label>
                    <div className="relative">
                      <input
                        type={showRegConfirmPass ? 'text' : 'password'}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Повторите пароль"
                        autoComplete="new-password"
                        className={`w-full pl-3.5 pr-10 py-2.5 bg-[#07090D] border rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none ${
                          regConfirmPassword.length > 0 && !passwordsMatch
                            ? 'border-red-500/60 focus:border-red-500'
                            : passwordsMatch
                            ? 'border-emerald-500/60 focus:border-emerald-500'
                            : 'border-white/[0.09] focus:border-emerald-500'
                        }`}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirmPass(!showRegConfirmPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        aria-label="Показать или скрыть повтор пароля"
                      >
                        {showRegConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Mandatory Terms Agreement Checkbox */}
                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#07090D] border border-white/[0.07] cursor-pointer hover:border-white/[0.14] transition-colors">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#0D1118] text-emerald-500 focus:ring-emerald-500 focus:ring-offset-0 shrink-0"
                    required
                  />
                  <span className="text-xs text-slate-300 leading-relaxed">
                    Я принимаю{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setIsTermsOpen(true);
                      }}
                      className="text-[#E2C98F] hover:text-white underline underline-offset-2"
                    >
                      Пользовательское соглашение и Политику AML/KYC
                    </button>{' '}
                    сервиса KryptonEX и подтверждаю корректность введённых данных.
                  </span>
                </label>

                <button
                  type="submit"
                  className="w-full py-3 px-6 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <span>Создать личный кабинет</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Логин или UID
                  </label>
                  <input
                    type="text"
                    value={loginInput}
                    onChange={(e) => setLoginInput(e.target.value)}
                    placeholder="Введите логин (например: andrey_k)"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Пароль
                  </label>
                  <div className="relative">
                    <input
                      type={showLoginPass ? 'text' : 'password'}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Введите пароль"
                      autoComplete="current-password"
                      className="w-full pl-3.5 pr-10 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass(!showLoginPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                      aria-label="Показать или скрыть пароль"
                    >
                      {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-6 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>Войти в личный кабинет</span>
                </button>
              </form>
            )}
          </div>

          {/* Discreet Demo Accounts Switcher for Testing */}
          <div className="border-t border-white/[0.07] pt-5 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Быстрый вход в тестовые профили:</span>
              <span className="font-mono text-slate-500">пароль по умолчанию: 123456</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {demoUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleDemoQuickLogin(u)}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-300 hover:text-white transition-colors flex items-center gap-2"
                >
                  <span className="font-mono text-emerald-400">{u.login}</span>
                  <span className="text-slate-500">·</span>
                  <span>{u.withdrawalsFrozen ? 'Спор/Блок' : 'Активен'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Terms Modal */}
      {isTermsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setIsTermsOpen(false)}
        >
          <div
            className="w-full max-w-lg surface-luxury rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#E2C98F]" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Соглашение и AML-политика
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTermsOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-300 space-y-2.5 leading-relaxed max-h-72 overflow-y-auto pr-1">
              <p>
                1. Пользователь обязуется использовать для пополнения и вывода только законно полученные цифровые активы и реквизиты, не связанные с санкционными списками или нелегальными площадками.
              </p>
              <p>
                2. Сервис оставляет за собой право временно приостановить вывод средств при срабатывании AML-триггеров до предоставления клиентом альтернативных чистых реквизитов или подтверждения происхождения средств.
              </p>
              <p>
                3. Персональные адреса для депозита, выданные оператором в личном кабинете или через чат поддержки, действительны исключительно для указанной сети блокчейна.
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setIsTermsOpen(false);
                }}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold text-xs rounded-xl transition-colors"
              >
                Принять условия
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
