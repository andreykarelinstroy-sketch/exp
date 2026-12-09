import React, { useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Eye,
  EyeOff,
  Lock,
  UserCheck,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  FileText,
  X,
  Loader2,
  LogOut,
} from 'lucide-react';
import { UserProfile } from '../types/user';
import {
  registerUserWithCredentials,
  loginUserWithCredentials,
  signInWithGoogleCabinet,
  createCloudUserProfile,
  logoutUser,
} from '../services/userService';

interface CabinetAuthGateProps {
  onAuthenticated: (user: UserProfile) => void;
  pendingGoogleUser?: FirebaseUser | null;
  onCancelPendingGoogle?: () => void;
  isTelegramWebApp?: boolean;
  telegramUsername?: string;
  telegramChatId?: string;
}

export const CabinetAuthGate: React.FC<CabinetAuthGateProps> = ({
  onAuthenticated,
  pendingGoogleUser,
  onCancelPendingGoogle,
  isTelegramWebApp = false,
  telegramUsername,
  telegramChatId,
}) => {
  const [mode, setMode] = useState<'register' | 'login'>('register');

  // Login state
  const [loginInput, setLoginInput] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Register state
  const [regLogin, setRegLogin] = useState(() => {
    if (pendingGoogleUser?.email) {
      return pendingGoogleUser.email
        .split('@')[0]
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 32);
    }
    if (telegramUsername) {
      return telegramUsername.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 32);
    }
    return '';
  });
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirmPass, setShowRegConfirmPass] = useState(false);

  // Google pending profile state
  const [googlePendingUser, setGooglePendingUser] = useState<FirebaseUser | null>(
    pendingGoogleUser || null
  );

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isTermsOpen, setIsTermsOpen] = useState(false);

  const activePendingGoogle = pendingGoogleUser || googlePendingUser;

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsLoading(true);
    try {
      const res = await signInWithGoogleCabinet();
      if (!res.success || !res.firebaseUser) {
        setError(res.error || 'Не удалось выполнить вход через Google');
        return;
      }
      if (res.profile) {
        onAuthenticated(res.profile);
      } else {
        const defaultLogin = (res.firebaseUser.email || 'client')
          .split('@')[0]
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 32);
        setRegLogin(defaultLogin);
        setGooglePendingUser(res.firebaseUser);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompleteGoogleRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePendingGoogle) return;
    setError(null);

    const cleanLogin = regLogin.trim();
    if (cleanLogin.length < 3 || !/^[a-zA-Z0-9._-]+$/.test(cleanLogin)) {
      setError('Логин должен содержать от 3 символов (латиница, цифры, . _ -)');
      return;
    }
    if (!acceptedTerms) {
      setError('Подтвердите согласие с правилами сервиса');
      return;
    }

    setIsLoading(true);
    try {
      const profile = await createCloudUserProfile({
        firebaseUser: activePendingGoogle,
        login: cleanLogin,
        acceptedTerms,
        verificationLevel: 'verified',
        telegramUsername,
        telegramChatId,
      });
      setGooglePendingUser(null);
      onAuthenticated(profile);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка создания профиля');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const res = await loginUserWithCredentials(loginInput, loginPassword);
      if (!res.success || !res.user) {
        setError(res.error || 'Ошибка входа');
        return;
      }
      onAuthenticated(res.user);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const res = await registerUserWithCredentials({
        login: regLogin,
        password: regPassword,
        confirmPassword: regConfirmPassword,
        acceptedTerms,
        telegramUsername,
        telegramChatId,
      });
      if (!res.success || !res.user) {
        setError(res.error || 'Ошибка регистрации');
        return;
      }
      onAuthenticated(res.user);
    } finally {
      setIsLoading(false);
    }
  };

  const passwordsMatch = regPassword.length > 0 && regPassword === regConfirmPassword;

  return (
    <div className="w-full max-w-5xl mx-auto">
      <div className="surface-luxury rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Brand & Security Column */}
        <div className="lg:col-span-5 p-5 sm:p-9 bg-[#080B10] border-b lg:border-b-0 lg:border-r border-white/[0.07] flex flex-col justify-between space-y-5 sm:space-y-8">
          <div className="space-y-3 sm:space-y-4">
            <p className="text-xs font-medium text-[#E2C98F] tracking-wide">
              Личный кабинет · Cloud Private Desk
            </p>
            <h2 className="font-display text-lg sm:text-2xl font-semibold text-white tracking-tight leading-snug text-balance">
              Доступ к балансам, депозитам и истории сделок
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              {isTelegramWebApp
                ? 'Вы открыли приложение в Telegram. Рекомендуем регистрацию по логину и паролю — она работает мгновенно и синхронизируется с веб-версией.'
                : 'Ваш аккаунт синхронизируется с облаком в реальном времени на любом устройстве и браузере — без подтверждения по коду из письма.'}
            </p>
          </div>

          <div className="hidden sm:block space-y-3 border-t border-white/[0.07] pt-6 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Персональные адреса для пополнения выдаются оператором и сразу появляются в кабинете</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Единая облачная история крипто-депозитов, обменов и выводов на карты РФ</span>
            </div>
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-[#E2C98F] shrink-0 mt-0.5" />
              <span>Прямой чат с поддержкой и защита сделок при спорных ситуациях</span>
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 p-5 sm:p-9 flex flex-col justify-between space-y-5 sm:space-y-6">
          {activePendingGoogle ? (
            <form onSubmit={handleCompleteGoogleRegistration} className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    Завершение регистрации
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Аккаунт Google: <span className="text-emerald-400 font-mono">{activePendingGoogle.email}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await logoutUser();
                    setGooglePendingUser(null);
                    if (onCancelPendingGoogle) onCancelPendingGoogle();
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-slate-300 flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Выйти</span>
                </button>
              </div>

              {error && (
                <div className="p-3.5 bg-red-950/40 border border-red-500/35 rounded-xl text-xs text-red-300">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Выберите логин в кабинете
                </label>
                <input
                  type="text"
                  value={regLogin}
                  onChange={(e) => setRegLogin(e.target.value)}
                  placeholder="Например: karelinstroy"
                  className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  required
                />
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Латинские буквы, цифры, точка или подчёркивание (от 3 символов)
                </span>
              </div>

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
                  сервиса KryptonEX.
                </span>
              </label>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-6 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-bold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Открыть личный кабинет</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Instant Google Sign-In */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoading}
                className="w-full py-3 px-4 bg-white hover:bg-slate-100 disabled:opacity-60 text-[#080B10] font-semibold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center gap-2.5 shadow-lg"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Быстрый вход или регистрация через Google</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <div className="flex-1 h-px bg-white/[0.08]" />
                <span>или по логину и паролю</span>
                <div className="flex-1 h-px bg-white/[0.08]" />
              </div>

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
                <div className="p-3.5 bg-red-950/40 border border-red-500/35 rounded-xl text-xs text-red-300 leading-relaxed">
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
                      className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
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
                          className="w-full pl-3.5 pr-10 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPass(!showRegPass)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-1"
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
                          className={`w-full pl-3.5 pr-10 py-2.5 bg-[#07090D] border rounded-xl text-base sm:text-sm text-white placeholder-slate-600 focus:outline-none ${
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
                    disabled={isLoading}
                    className="w-full py-3 px-6 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-bold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Создать личный кабинет</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Логин
                    </label>
                    <input
                      type="text"
                      value={loginInput}
                      onChange={(e) => setLoginInput(e.target.value)}
                      placeholder="Введите ваш логин"
                      autoComplete="username"
                      className="w-full px-3.5 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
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
                        className="w-full pl-3.5 pr-10 py-2.5 bg-[#07090D] border border-white/[0.09] rounded-xl text-base sm:text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPass(!showLoginPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-1"
                        aria-label="Показать или скрыть пароль"
                      >
                        {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[46px] py-3 px-6 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-bold rounded-xl text-xs sm:text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Войти в личный кабинет</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Terms Modal */}
      {isTermsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setIsTermsOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg surface-luxury rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden w-10 h-1 bg-white/20 rounded-full mx-auto -mt-1 mb-1" />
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
