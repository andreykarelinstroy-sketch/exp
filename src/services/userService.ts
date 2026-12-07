import { UserProfile, DepositTransaction, WithdrawalTransaction } from '../types/user';
import { ExchangeOrder } from '../types/crypto';
import { getStoredOrders } from './orderStorage';
import { generateTxHash } from '../utils/validators';
import { getMasterAddressForNetwork } from './blockchainService';

const USERS_STORAGE_KEY = 'kryptonex_users_v3';
const CURRENT_USER_KEY = 'kryptonex_current_user_v3';
const DEPOSITS_STORAGE_KEY = 'kryptonex_deposits_v2';
const WITHDRAWALS_STORAGE_KEY = 'kryptonex_withdrawals_v2';

export const USERS_UPDATED_EVENT = 'kryptonex-users-updated';

// Lightweight deterministic credential obfuscation for test-mode local storage
export function encodeTestPassword(password: string): string {
  let hash = 5381;
  for (let i = 0; i < password.length; i++) {
    hash = (hash * 33) ^ password.charCodeAt(i);
  }
  return `kex_${(hash >>> 0).toString(16)}`;
}

const SEED_USERS: UserProfile[] = [
  {
    id: 'UID-849102',
    login: 'andrey_k',
    email: 'andreykarelinstroy@gmail.com',
    name: 'Андрей Карелин',
    passwordHash: encodeTestPassword('123456'),
    role: 'user',
    registeredAt: Date.now() - 30 * 24 * 60 * 60 * 1000,
    acceptedTermsAt: Date.now() - 30 * 24 * 60 * 60 * 1000,
    balances: {
      usdt: 3450.0,
      btc: 0.085,
      eth: 1.25,
      ton: 140.0,
      rub: 125000.0,
      sol: 5.2,
    },
    withdrawalsFrozen: false,
    disputeOpen: false,
    telegramUsername: '@andrey_karelin',
    verificationLevel: 'verified',
    customDepositWallets: {
      'usdt-trc20': 'TYDZSZwGLHGtZ2q2P7JuS7and83Pfqprnd',
    },
  },
  {
    id: 'UID-419205',
    login: 'vlad_trader',
    email: 'vladislav.trader@mail.ru',
    name: 'Владислав Смирнов',
    passwordHash: encodeTestPassword('123456'),
    role: 'user',
    registeredAt: Date.now() - 12 * 24 * 60 * 60 * 1000,
    acceptedTermsAt: Date.now() - 12 * 24 * 60 * 60 * 1000,
    balances: {
      usdt: 8200.0,
      btc: 0.12,
      rub: 0.0,
    },
    withdrawalsFrozen: true,
    freezeReason: 'Подозрительный депозит из миксера (AML 78%). Ожидает проверки происхождения средств.',
    frozenAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
    disputeOpen: true,
    disputeReason: 'Клиент оспаривает блокировку вывода $8,200 USDT. Загружены чеки с P2P биржи Bybit.',
    disputeOpenedAt: Date.now() - 36 * 60 * 60 * 1000,
    disputedWithdrawalId: 'WTH-39201',
    telegramUsername: '@vlad_smirnov_crypto',
    verificationLevel: 'standard',
  },
  {
    id: 'UID-612984',
    login: 'olga_invest',
    email: 'olga.invest@gmail.com',
    name: 'Ольга Морозова',
    passwordHash: encodeTestPassword('123456'),
    role: 'user',
    registeredAt: Date.now() - 5 * 24 * 60 * 60 * 1000,
    acceptedTermsAt: Date.now() - 5 * 24 * 60 * 60 * 1000,
    balances: {
      usdt: 1250.0,
      ton: 85.0,
      rub: 45000.0,
    },
    withdrawalsFrozen: false,
    disputeOpen: false,
    verificationLevel: 'verified',
  },
];

const SEED_DEPOSITS: DepositTransaction[] = [
  {
    id: 'DEP-81920',
    userId: 'UID-849102',
    currencyId: 'usdt',
    networkId: 'usdt-trc20',
    amount: 1500,
    depositAddress: 'TYDZSZwGLHGtZ2q2P7JuS7and83Pfqprnd',
    txHash: '0x8f7a93c4b12d5e6a7c8b9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0',
    status: 'confirmed',
    createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
    confirmedAt: Date.now() - 3 * 24 * 60 * 60 * 1000 + 120000,
  },
  {
    id: 'DEP-49102',
    userId: 'UID-419205',
    currencyId: 'usdt',
    networkId: 'usdt-trc20',
    amount: 8200,
    depositAddress: 'TLx9B28zQ9xWpX8qG7L2m8vN3b7Z5a4C1x',
    txHash: '0x4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f08f7a93c4b12d5e6a7c8b9d0e1f2a3b',
    status: 'confirmed',
    createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
    confirmedAt: Date.now() - 2 * 24 * 60 * 60 * 1000 + 180000,
  },
];

const SEED_WITHDRAWALS: WithdrawalTransaction[] = [
  {
    id: 'WTH-39201',
    userId: 'UID-419205',
    currencyId: 'usdt',
    networkId: 'usdt-trc20',
    amount: 5000,
    fee: 1.5,
    receiveAmount: 4998.5,
    targetAddress: 'TPgK8m2vN3b7Z5a4C1xTLx9B28zQ9xWpX8',
    status: 'in_dispute',
    freezeReason: 'Вывод приостановлен администратором (AML 78%). Требуется предоставить чистый кошелек или карту РФ.',
    providedReplacementAddress: 'TNo9B28zQ9xWpX8qG7L2m8vN3b7Z5a4C99',
    providedReplacementMemo: '',
    clientDisputeComment: 'Предоставляю чистый верифицированный адрес кошелька TRC-20 с биржи OKX взамен заблокированного.',
    replacementSubmittedAt: Date.now() - 6 * 60 * 60 * 1000,
    createdAt: Date.now() - 36 * 60 * 60 * 1000,
    updatedAt: Date.now() - 6 * 60 * 60 * 1000,
  },
  {
    id: 'WTH-74819',
    userId: 'UID-849102',
    currencyId: 'rub',
    networkId: 'rub-sbp',
    amount: 50000,
    fee: 50,
    receiveAmount: 49950,
    targetAddress: '+7 (999) 782-94-11',
    status: 'completed',
    payoutTxHash: '0xSBP-49182941029418241',
    createdAt: Date.now() - 5 * 24 * 60 * 60 * 1000,
    updatedAt: Date.now() - 5 * 24 * 60 * 60 * 1000 + 300000,
  },
];

function notifyUsersChanged(): void {
  window.dispatchEvent(new CustomEvent(USERS_UPDATED_EVENT));
}

export function getAllUsers(): UserProfile[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(SEED_USERS));
      return SEED_USERS;
    }
    const parsed: UserProfile[] = JSON.parse(raw);
    return parsed.map((u) => ({
      ...u,
      login: u.login || u.email?.split('@')[0] || u.id.toLowerCase(),
    }));
  } catch {
    return SEED_USERS;
  }
}

export function saveAllUsers(users: UserProfile[]): void {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    notifyUsersChanged();
  } catch (e) {
    console.error('Failed to save users', e);
  }
}

export function getUserById(userId: string): UserProfile | null {
  const users = getAllUsers();
  return users.find((u) => u.id === userId) || null;
}

export function saveUser(user: UserProfile): void {
  const users = getAllUsers();
  const idx = users.findIndex((u) => u.id === user.id);
  if (idx >= 0) {
    users[idx] = user;
  } else {
    users.unshift(user);
  }
  saveAllUsers(users);

  const cur = getCurrentUser();
  if (cur && cur.id === user.id) {
    setCurrentUser(user);
  }
}

export function getCurrentUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    if (!raw) return null;
    const parsed: UserProfile = JSON.parse(raw);
    // Always sync with latest record in users list (so admin wallet assignments / freezes apply live)
    const fresh = getAllUsers().find((u) => u.id === parsed.id);
    return fresh || parsed;
  } catch {
    return null;
  }
}

export function setCurrentUser(user: UserProfile | null): void {
  try {
    if (!user) {
      localStorage.removeItem(CURRENT_USER_KEY);
    } else {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
    }
    notifyUsersChanged();
  } catch (e) {
    console.error('Failed to set current user', e);
  }
}

export function registerUserWithCredentials(params: {
  login: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}): { success: boolean; user?: UserProfile; error?: string } {
  const cleanLogin = params.login.trim();

  if (cleanLogin.length < 3) {
    return { success: false, error: 'Логин должен содержать минимум 3 символа' };
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(cleanLogin)) {
    return { success: false, error: 'Логин может содержать только латинские буквы, цифры и символы . _ -' };
  }
  if (params.password.length < 6) {
    return { success: false, error: 'Пароль должен содержать минимум 6 символов' };
  }
  if (params.password !== params.confirmPassword) {
    return { success: false, error: 'Пароли не совпадают' };
  }
  if (!params.acceptedTerms) {
    return { success: false, error: 'Необходимо подтвердить согласие с правилами сервиса' };
  }

  const users = getAllUsers();
  const duplicate = users.find((u) => u.login.toLowerCase() === cleanLogin.toLowerCase());
  if (duplicate) {
    return { success: false, error: 'Этот логин уже занят. Выберите другой.' };
  }

  const num = Math.floor(100000 + Math.random() * 900000);
  const newUser: UserProfile = {
    id: `UID-${num}`,
    login: cleanLogin,
    email: `${cleanLogin.toLowerCase()}@kryptonex.user`,
    name: cleanLogin,
    passwordHash: encodeTestPassword(params.password),
    role: 'user',
    registeredAt: Date.now(),
    acceptedTermsAt: Date.now(),
    balances: {
      usdt: 0,
      btc: 0,
      eth: 0,
      ton: 0,
      rub: 0,
    },
    withdrawalsFrozen: false,
    disputeOpen: false,
    verificationLevel: 'standard',
    customDepositWallets: {},
  };

  users.unshift(newUser);
  saveAllUsers(users);
  setCurrentUser(newUser);
  return { success: true, user: newUser };
}

export function loginUserWithCredentials(
  loginOrEmail: string,
  password: string
): { success: boolean; user?: UserProfile; error?: string } {
  const query = loginOrEmail.trim().toLowerCase();
  if (!query || !password) {
    return { success: false, error: 'Введите логин и пароль' };
  }

  const users = getAllUsers();
  const found = users.find(
    (u) =>
      u.login.toLowerCase() === query ||
      u.email.toLowerCase() === query ||
      u.id.toLowerCase() === query
  );

  if (!found) {
    return { success: false, error: 'Аккаунт с таким логином не найден' };
  }

  if (found.passwordHash && found.passwordHash !== encodeTestPassword(password)) {
    return { success: false, error: 'Неверный пароль' };
  }

  setCurrentUser(found);
  return { success: true, user: found };
}

export function logoutUser(): void {
  setCurrentUser(null);
}

// ----------------- ADMIN WALLET ASSIGNMENT FOR USER -----------------

export function assignUserDepositWallet(params: {
  userId: string;
  networkId: string;
  address: string;
  memo?: string;
}): UserProfile | null {
  const user = getUserById(params.userId);
  if (!user) return null;

  const wallets = { ...(user.customDepositWallets || {}) };
  const memos = { ...(user.customDepositMemos || {}) };

  const cleanAddress = params.address.trim();
  if (cleanAddress) {
    wallets[params.networkId] = cleanAddress;
  } else {
    delete wallets[params.networkId];
  }

  if (params.memo && params.memo.trim()) {
    memos[params.networkId] = params.memo.trim();
  } else {
    delete memos[params.networkId];
  }

  user.customDepositWallets = wallets;
  user.customDepositMemos = memos;
  saveUser(user);
  return user;
}

export function resolveDepositAddressForUser(
  user: UserProfile,
  networkId: string
): { address: string; memo?: string; isPersonal: boolean } {
  const personalAddr = user.customDepositWallets?.[networkId];
  const personalMemo = user.customDepositMemos?.[networkId];

  if (personalAddr && personalAddr.trim()) {
    return {
      address: personalAddr.trim(),
      memo: personalMemo?.trim() || undefined,
      isPersonal: true,
    };
  }

  return {
    address: getMasterAddressForNetwork(networkId),
    memo: `ID-${user.id.slice(-4)}`,
    isPersonal: false,
  };
}

// ----------------- DEPOSITS -----------------

export function getAllDeposits(): DepositTransaction[] {
  try {
    const raw = localStorage.getItem(DEPOSITS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(DEPOSITS_STORAGE_KEY, JSON.stringify(SEED_DEPOSITS));
      return SEED_DEPOSITS;
    }
    return JSON.parse(raw);
  } catch {
    return SEED_DEPOSITS;
  }
}

export function saveAllDeposits(deposits: DepositTransaction[]): void {
  try {
    localStorage.setItem(DEPOSITS_STORAGE_KEY, JSON.stringify(deposits));
    notifyUsersChanged();
  } catch (e) {
    console.error('Failed to save deposits', e);
  }
}

export function getUserDeposits(userId: string): DepositTransaction[] {
  return getAllDeposits().filter((d) => d.userId === userId);
}

export function createDeposit(
  userId: string,
  currencyId: string,
  networkId: string,
  amount: number,
  depositAddress: string,
  depositMemo?: string
): DepositTransaction {
  const num = Math.floor(10000 + Math.random() * 90000);
  const newDeposit: DepositTransaction = {
    id: `DEP-${num}`,
    userId,
    currencyId,
    networkId,
    amount,
    depositAddress,
    depositMemo,
    status: 'pending',
    createdAt: Date.now(),
  };

  const all = getAllDeposits();
  all.unshift(newDeposit);
  saveAllDeposits(all);
  return newDeposit;
}

export function confirmDeposit(depositId: string): DepositTransaction | null {
  const all = getAllDeposits();
  const idx = all.findIndex((d) => d.id === depositId);
  if (idx === -1) return null;

  const dep = all[idx];
  if (dep.status === 'confirmed') return dep;

  dep.status = 'confirmed';
  dep.confirmedAt = Date.now();
  dep.txHash = generateTxHash(dep.networkId);
  all[idx] = dep;
  saveAllDeposits(all);

  const user = getUserById(dep.userId);
  if (user) {
    const currentBal = user.balances[dep.currencyId] || 0;
    user.balances[dep.currencyId] = currentBal + dep.amount;
    saveUser(user);
  }

  return dep;
}

// ----------------- WITHDRAWALS -----------------

export function getAllWithdrawals(): WithdrawalTransaction[] {
  try {
    const raw = localStorage.getItem(WITHDRAWALS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(WITHDRAWALS_STORAGE_KEY, JSON.stringify(SEED_WITHDRAWALS));
      return SEED_WITHDRAWALS;
    }
    return JSON.parse(raw);
  } catch {
    return SEED_WITHDRAWALS;
  }
}

export function saveAllWithdrawals(withdrawals: WithdrawalTransaction[]): void {
  try {
    localStorage.setItem(WITHDRAWALS_STORAGE_KEY, JSON.stringify(withdrawals));
    notifyUsersChanged();
  } catch (e) {
    console.error('Failed to save withdrawals', e);
  }
}

export function getUserWithdrawals(userId: string): WithdrawalTransaction[] {
  return getAllWithdrawals().filter((w) => w.userId === userId);
}

export function createWithdrawal(params: {
  userId: string;
  currencyId: string;
  networkId: string;
  amount: number;
  fee: number;
  targetAddress: string;
  memo?: string;
}): { success: boolean; withdrawal?: WithdrawalTransaction; error?: string } {
  const { userId, currencyId, networkId, amount, fee, targetAddress, memo } = params;

  const user = getUserById(userId);
  if (!user) {
    return { success: false, error: 'Пользователь не найден' };
  }

  if (user.withdrawalsFrozen) {
    return {
      success: false,
      error: `Выводы для вашего кабинета временно заблокированы администратором: ${
        user.freezeReason || 'Проверка службы безопасности'
      }. Пожалуйста, свяжитесь с поддержкой.`,
    };
  }

  const currentBal = user.balances[currencyId] || 0;
  if (currentBal < amount) {
    return {
      success: false,
      error: `Недостаточно средств на балансе. Доступно: ${currentBal.toLocaleString()} ${currencyId.toUpperCase()}`,
    };
  }

  const receiveAmount = Math.max(0, amount - fee);
  if (receiveAmount <= 0) {
    return { success: false, error: 'Сумма вывода должна превышать комиссию сети' };
  }

  user.balances[currencyId] = currentBal - amount;
  saveUser(user);

  const num = Math.floor(10000 + Math.random() * 90000);
  const withdrawal: WithdrawalTransaction = {
    id: `WTH-${num}`,
    userId,
    currencyId,
    networkId,
    amount,
    fee,
    receiveAmount,
    targetAddress,
    memo,
    status: 'pending',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const all = getAllWithdrawals();
  all.unshift(withdrawal);
  saveAllWithdrawals(all);

  return { success: true, withdrawal };
}

// ----------------- ADMIN CONTROLS -----------------

export function freezeUserWithdrawals(userId: string, reason: string): UserProfile | null {
  const user = getUserById(userId);
  if (!user) return null;

  user.withdrawalsFrozen = true;
  user.freezeReason = reason;
  user.frozenAt = Date.now();
  user.disputeOpen = true;
  user.disputeReason = `Заморозка выводов: ${reason}`;
  user.disputeOpenedAt = Date.now();
  saveUser(user);

  const withdrawals = getAllWithdrawals();
  let changed = false;
  withdrawals.forEach((w) => {
    if (w.userId === userId && w.status === 'pending') {
      w.status = 'frozen_by_admin';
      w.freezeReason = reason;
      w.updatedAt = Date.now();
      changed = true;
    }
  });
  if (changed) {
    saveAllWithdrawals(withdrawals);
  }

  return user;
}

export function unfreezeUserWithdrawals(userId: string): UserProfile | null {
  const user = getUserById(userId);
  if (!user) return null;

  user.withdrawalsFrozen = false;
  user.freezeReason = undefined;
  user.frozenAt = undefined;
  saveUser(user);

  const withdrawals = getAllWithdrawals();
  let changed = false;
  withdrawals.forEach((w) => {
    if (w.userId === userId && w.status === 'frozen_by_admin') {
      w.status = 'pending';
      w.updatedAt = Date.now();
      changed = true;
    }
  });
  if (changed) {
    saveAllWithdrawals(withdrawals);
  }

  return user;
}

export function freezeWithdrawalAndOpenDispute(
  withdrawalId: string,
  reason: string
): WithdrawalTransaction | null {
  const withdrawals = getAllWithdrawals();
  const idx = withdrawals.findIndex((w) => w.id === withdrawalId);
  if (idx === -1) return null;

  const w = withdrawals[idx];
  w.status = 'in_dispute';
  w.freezeReason = reason;
  w.updatedAt = Date.now();
  withdrawals[idx] = w;
  saveAllWithdrawals(withdrawals);

  const user = getUserById(w.userId);
  if (user) {
    user.withdrawalsFrozen = true;
    user.freezeReason = reason;
    user.disputeOpen = true;
    user.disputeReason = reason;
    user.disputeOpenedAt = Date.now();
    user.disputedWithdrawalId = withdrawalId;
    saveUser(user);
  }

  return w;
}

export function submitDisputeReplacementAddress(params: {
  withdrawalId: string;
  newAddress: string;
  memo?: string;
  clientComment?: string;
}): { success: boolean; withdrawal?: WithdrawalTransaction; error?: string } {
  const { withdrawalId, newAddress, memo, clientComment } = params;
  const cleanAddr = newAddress.trim();
  if (!cleanAddr) {
    return { success: false, error: 'Пожалуйста, введите новый адрес кошелька или номер карты' };
  }

  const withdrawals = getAllWithdrawals();
  const idx = withdrawals.findIndex((w) => w.id === withdrawalId);
  if (idx === -1) {
    return { success: false, error: 'Заявка на вывод не найдена' };
  }

  const w = withdrawals[idx];
  w.status = 'in_dispute';
  w.providedReplacementAddress = cleanAddr;
  w.providedReplacementMemo = memo?.trim();
  w.clientDisputeComment = clientComment?.trim() || 'Клиент предоставил новый адрес кошелька для решения спора.';
  w.replacementSubmittedAt = Date.now();
  w.updatedAt = Date.now();

  withdrawals[idx] = w;
  saveAllWithdrawals(withdrawals);

  const user = getUserById(w.userId);
  if (user) {
    user.disputeOpen = true;
    user.disputeReason = `Клиент предоставил новый адрес для вывода: ${cleanAddr.slice(0, 12)}...`;
    saveUser(user);
  }

  return { success: true, withdrawal: w };
}

export function resolveDisputeAndManualPayout(params: {
  withdrawalId: string;
  resolutionNote: string;
  payoutAddress?: string;
  customTxHash?: string;
}): { success: boolean; withdrawal?: WithdrawalTransaction; error?: string } {
  const { withdrawalId, resolutionNote, payoutAddress, customTxHash } = params;
  const withdrawals = getAllWithdrawals();
  const idx = withdrawals.findIndex((w) => w.id === withdrawalId);
  if (idx === -1) {
    return { success: false, error: 'Заявка на вывод не найдена' };
  }

  const w = withdrawals[idx];

  if (payoutAddress && payoutAddress.trim() && payoutAddress.trim() !== w.targetAddress) {
    w.originalTargetAddress = w.targetAddress;
    w.targetAddress = payoutAddress.trim();
  } else if (w.providedReplacementAddress) {
    w.originalTargetAddress = w.targetAddress;
    w.targetAddress = w.providedReplacementAddress;
  }

  w.status = 'completed';
  w.resolvedByAdmin = true;
  w.resolvedAt = Date.now();
  w.disputeResolutionNote = resolutionNote;
  w.payoutTxHash = customTxHash || generateTxHash(w.networkId);
  w.updatedAt = Date.now();

  withdrawals[idx] = w;
  saveAllWithdrawals(withdrawals);

  const user = getUserById(w.userId);
  if (user) {
    user.disputeOpen = false;
    user.disputeReason = undefined;
    user.disputedWithdrawalId = undefined;
    user.withdrawalsFrozen = false;
    user.freezeReason = undefined;
    saveUser(user);
  }

  return { success: true, withdrawal: w };
}

export function rejectWithdrawalAndRefund(
  withdrawalId: string,
  reason: string
): { success: boolean; error?: string } {
  const withdrawals = getAllWithdrawals();
  const idx = withdrawals.findIndex((w) => w.id === withdrawalId);
  if (idx === -1) {
    return { success: false, error: 'Заявка на вывод не найдена' };
  }

  const w = withdrawals[idx];
  if (w.status === 'completed') {
    return { success: false, error: 'Нельзя отклонить уже выполненную выплату' };
  }

  w.status = 'rejected';
  w.freezeReason = reason;
  w.updatedAt = Date.now();
  withdrawals[idx] = w;
  saveAllWithdrawals(withdrawals);

  const user = getUserById(w.userId);
  if (user) {
    const cur = user.balances[w.currencyId] || 0;
    user.balances[w.currencyId] = cur + w.amount;
    saveUser(user);
  }

  return { success: true };
}

export function getClientTransactions(userId: string): {
  orders: ExchangeOrder[];
  deposits: DepositTransaction[];
  withdrawals: WithdrawalTransaction[];
} {
  const allOrders = getStoredOrders();
  const clientOrders = allOrders.filter(
    (o) => o.userId === userId || (o.contactEmail && getUserById(userId)?.email.toLowerCase() === o.contactEmail.toLowerCase())
  );
  const deposits = getUserDeposits(userId);
  const withdrawals = getUserWithdrawals(userId);

  return {
    orders: clientOrders,
    deposits,
    withdrawals,
  };
}
