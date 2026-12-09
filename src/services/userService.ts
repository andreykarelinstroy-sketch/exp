import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { UserProfile, DepositTransaction, WithdrawalTransaction } from '../types/user';
import { CurrencyNetwork } from '../types/crypto';
import { generateTxHash } from '../utils/validators';
import { getMasterAddressForNetwork } from './blockchainService';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  stripUndefined,
  tsToMillis,
} from '../firebase';

export const USERS_UPDATED_EVENT = 'kryptonex-users-updated';

function mapUserDoc(raw: Record<string, unknown>): UserProfile {
  return {
    id: String(raw.id || ''),
    clientCode: raw.clientCode ? String(raw.clientCode) : undefined,
    login: String(raw.login || ''),
    email: String(raw.email || ''),
    name: String(raw.name || raw.login || 'Клиент'),
    role: raw.role === 'admin' ? 'admin' : 'user',
    verificationLevel: raw.verificationLevel === 'verified' ? 'verified' : 'standard',
    withdrawalsFrozen: Boolean(raw.withdrawalsFrozen),
    freezeReason: raw.freezeReason ? String(raw.freezeReason) : undefined,
    frozenAt: typeof raw.frozenAt === 'number' ? raw.frozenAt : undefined,
    disputeOpen: Boolean(raw.disputeOpen),
    disputeReason: raw.disputeReason ? String(raw.disputeReason) : undefined,
    disputeOpenedAt: typeof raw.disputeOpenedAt === 'number' ? raw.disputeOpenedAt : undefined,
    disputedWithdrawalId: raw.disputedWithdrawalId ? String(raw.disputedWithdrawalId) : undefined,
    telegramUsername: raw.telegramUsername ? String(raw.telegramUsername) : undefined,
    telegramChatId: raw.telegramChatId ? String(raw.telegramChatId) : undefined,
    balances: (raw.balances as Record<string, number>) || { usdt: 0, btc: 0, eth: 0, ton: 0, rub: 0 },
    customDepositWallets: (raw.customDepositWallets as Record<string, string>) || {},
    customDepositMemos: (raw.customDepositMemos as Record<string, string>) || {},
    acceptedTermsAt: typeof raw.acceptedTermsAt === 'number' ? raw.acceptedTermsAt : undefined,
    registeredAt: tsToMillis(raw.registeredAt),
  };
}

function mapDepositDoc(raw: Record<string, unknown>): DepositTransaction {
  return {
    id: String(raw.id || ''),
    userId: String(raw.userId || ''),
    currencyId: String(raw.currencyId || ''),
    networkId: String(raw.networkId || ''),
    amount: Number(raw.amount || 0),
    depositAddress: String(raw.depositAddress || ''),
    depositMemo: raw.depositMemo ? String(raw.depositMemo) : undefined,
    txHash: raw.txHash ? String(raw.txHash) : undefined,
    status: (raw.status as DepositTransaction['status']) || 'pending',
    submittedAt: typeof raw.submittedAt === 'number' ? raw.submittedAt : undefined,
    adminNote: raw.adminNote ? String(raw.adminNote) : undefined,
    rejectionReason: raw.rejectionReason ? String(raw.rejectionReason) : undefined,
    createdAt: tsToMillis(raw.createdAt),
    confirmedAt: raw.confirmedAt ? tsToMillis(raw.confirmedAt) : undefined,
  };
}

function mapWithdrawalDoc(raw: Record<string, unknown>): WithdrawalTransaction {
  return {
    id: String(raw.id || ''),
    userId: String(raw.userId || ''),
    currencyId: String(raw.currencyId || ''),
    networkId: String(raw.networkId || ''),
    bankName: raw.bankName ? String(raw.bankName) : undefined,
    amount: Number(raw.amount || 0),
    fee: Number(raw.fee || 0),
    receiveAmount: Number(raw.receiveAmount || 0),
    targetAddress: String(raw.targetAddress || ''),
    originalTargetAddress: raw.originalTargetAddress ? String(raw.originalTargetAddress) : undefined,
    memo: raw.memo ? String(raw.memo) : undefined,
    status: (raw.status as WithdrawalTransaction['status']) || 'pending',
    freezeReason: raw.freezeReason ? String(raw.freezeReason) : undefined,
    disputeResolutionNote: raw.disputeResolutionNote ? String(raw.disputeResolutionNote) : undefined,
    providedReplacementAddress: raw.providedReplacementAddress ? String(raw.providedReplacementAddress) : undefined,
    providedReplacementMemo: raw.providedReplacementMemo ? String(raw.providedReplacementMemo) : undefined,
    clientDisputeComment: raw.clientDisputeComment ? String(raw.clientDisputeComment) : undefined,
    replacementSubmittedAt: typeof raw.replacementSubmittedAt === 'number' ? raw.replacementSubmittedAt : undefined,
    resolvedByAdmin: typeof raw.resolvedByAdmin === 'boolean' ? raw.resolvedByAdmin : undefined,
    resolvedAt: typeof raw.resolvedAt === 'number' ? raw.resolvedAt : undefined,
    payoutTxHash: raw.payoutTxHash ? String(raw.payoutTxHash) : undefined,
    createdAt: tsToMillis(raw.createdAt),
    updatedAt: tsToMillis(raw.updatedAt),
  };
}

function sanitizeLogin(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  if (cleaned.length >= 3) return cleaned.slice(0, 48);
  return `user_${Math.floor(1000 + Math.random() * 9000)}`;
}

function makeClientCode(): string {
  return `UID-${Math.floor(100000 + Math.random() * 900000)}`;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserDoc(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createCloudUserProfile(params: {
  firebaseUser: FirebaseUser;
  login: string;
  acceptedTerms: boolean;
  verificationLevel?: 'standard' | 'verified';
  telegramUsername?: string;
  telegramChatId?: string;
}): Promise<UserProfile> {
  const {
    firebaseUser,
    login,
    acceptedTerms,
    verificationLevel = 'standard',
    telegramUsername,
    telegramChatId,
  } = params;
  const cleanLogin = login.trim();
  const clientCode = makeClientCode();
  const now = Date.now();
  const email = firebaseUser.email || `${cleanLogin.toLowerCase()}@kryptonex.app`;
  const displayName = firebaseUser.displayName || cleanLogin;

  const cleanTgUsername = telegramUsername?.trim().slice(0, 64) || undefined;
  const cleanTgChatId = telegramChatId?.trim().slice(0, 32) || undefined;

  const docData = stripUndefined({
    id: firebaseUser.uid,
    clientCode,
    login: cleanLogin,
    name: displayName,
    email,
    role: 'user' as const,
    verificationLevel,
    withdrawalsFrozen: false,
    disputeOpen: false,
    telegramUsername: cleanTgUsername,
    telegramChatId: cleanTgChatId,
    balances: {
      usdt: 0,
      btc: 0,
      eth: 0,
      ton: 0,
      rub: 0,
    },
    customDepositWallets: {},
    customDepositMemos: {},
    acceptedTermsAt: acceptedTerms ? now : now,
    registeredAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'users', firebaseUser.uid), docData);
    return {
      id: firebaseUser.uid,
      clientCode,
      login: cleanLogin,
      name: displayName,
      email,
      role: 'user',
      verificationLevel,
      withdrawalsFrozen: false,
      disputeOpen: false,
      telegramUsername: cleanTgUsername,
      telegramChatId: cleanTgChatId,
      balances: {
        usdt: 0,
        btc: 0,
        eth: 0,
        ton: 0,
        rub: 0,
      },
      customDepositWallets: {},
      customDepositMemos: {},
      acceptedTermsAt: now,
      registeredAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${firebaseUser.uid}`);
  }
}

export async function updateUserTelegramInfo(params: {
  userId: string;
  telegramChatId?: string;
  telegramUsername?: string;
}): Promise<void> {
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (params.telegramChatId !== undefined) {
    const cleanId = params.telegramChatId.trim().slice(0, 32);
    updates.telegramChatId = cleanId ? cleanId : deleteField();
  }
  if (params.telegramUsername !== undefined) {
    const cleanUser = params.telegramUsername.trim().slice(0, 64);
    updates.telegramUsername = cleanUser ? cleanUser : deleteField();
  }
  try {
    await updateDoc(doc(db, 'users', params.userId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.userId}`);
  }
}

export async function signInWithGoogleCabinet(): Promise<{
  success: boolean;
  firebaseUser?: FirebaseUser;
  profile?: UserProfile | null;
  error?: string;
}> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const existing = await fetchUserProfile(cred.user.uid);
    return {
      success: true,
      firebaseUser: cred.user,
      profile: existing,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user') {
      return { success: false, error: 'Окно авторизации Google было закрыто.' };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        success: false,
        error:
          'Этот домен пока не добавлен в Firebase Console (Authentication → Settings → Authorized domains).',
      };
    }
    const msg = err instanceof Error ? err.message : 'Ошибка авторизации через Google';
    return { success: false, error: msg };
  }
}

export async function registerUserWithCredentials(params: {
  login: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
  telegramUsername?: string;
  telegramChatId?: string;
}): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
  const cleanLogin = params.login.trim();

  if (cleanLogin.length < 3) {
    return { success: false, error: 'Логин должен содержать минимум 3 символа' };
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(cleanLogin)) {
    return {
      success: false,
      error: 'Логин может содержать только латинские буквы, цифры, точку или дефис . _ -',
    };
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

  const syntheticEmail = `${cleanLogin.toLowerCase()}@kryptonex.app`;

  try {
    const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, params.password);
    const profile = await createCloudUserProfile({
      firebaseUser: cred.user,
      login: cleanLogin,
      acceptedTerms: params.acceptedTerms,
      verificationLevel: 'standard',
      telegramUsername: params.telegramUsername,
      telegramChatId: params.telegramChatId,
    });
    return { success: true, user: profile };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return {
        success: false,
        error:
          'Регистрация по логину и паролю ещё не включена в Firebase Console (Authentication → Sign-in method → Email/Password). Войдите в 1 клик через Google выше или включите Email/Password.',
      };
    }
    if (code === 'auth/email-already-in-use') {
      return { success: false, error: 'Этот логин уже занят. Выберите другой или войдите.' };
    }
    if (code === 'auth/weak-password') {
      return { success: false, error: 'Пароль должен содержать минимум 6 символов.' };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        success: false,
        error:
          'Домен не добавлен в Firebase Console (Authentication → Settings → Authorized domains).',
      };
    }
    const msg = err instanceof Error ? err.message : 'Ошибка регистрации';
    return { success: false, error: msg };
  }
}

export async function loginUserWithCredentials(
  loginOrEmail: string,
  password: string
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
  const queryText = loginOrEmail.trim().toLowerCase();
  if (!queryText || !password) {
    return { success: false, error: 'Введите логин и пароль' };
  }

  const emailToSignIn = queryText.includes('@') ? queryText : `${queryText}@kryptonex.app`;

  try {
    const cred = await signInWithEmailAndPassword(auth, emailToSignIn, password);
    let profile = await fetchUserProfile(cred.user.uid);
    if (!profile) {
      profile = await createCloudUserProfile({
        firebaseUser: cred.user,
        login: sanitizeLogin(queryText.split('@')[0]),
        acceptedTerms: true,
        verificationLevel: 'standard',
      });
    }
    return { success: true, user: profile };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return {
        success: false,
        error:
          'Вход по логину и паролю ещё не включён в Firebase Console (Authentication → Sign-in method → Email/Password). Используйте вход через Google выше.',
      };
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return { success: false, error: 'Неверный логин или пароль' };
    }
    const msg = err instanceof Error ? err.message : 'Ошибка входа';
    return { success: false, error: msg };
  }
}

export async function logoutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (err) {
    console.error('Failed to sign out', err);
  }
}

// ----------------- SUBSCRIPTIONS -----------------

export function subscribeUserProfile(
  uid: string,
  onUpdate: (user: UserProfile | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
      } else {
        onUpdate(mapUserDoc(snap.data()));
      }
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeUserDeposits(
  userId: string,
  onUpdate: (deposits: DepositTransaction[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'deposits'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapDepositDoc(d.data()))
        .sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'deposits');
    }
  );
}

export function subscribeUserWithdrawals(
  userId: string,
  onUpdate: (withdrawals: WithdrawalTransaction[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'withdrawals'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapWithdrawalDoc(d.data()))
        .sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'withdrawals');
    }
  );
}

export function subscribeAllUsersForAdmin(
  onUpdate: (users: UserProfile[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'users'),
    orderBy('registeredAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => mapUserDoc(d.data())));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'users');
    }
  );
}

export function subscribeAllDepositsForAdmin(
  onUpdate: (deposits: DepositTransaction[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'deposits'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => mapDepositDoc(d.data())));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'deposits');
    }
  );
}

export function subscribeAllWithdrawalsForAdmin(
  onUpdate: (withdrawals: WithdrawalTransaction[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'withdrawals'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => mapWithdrawalDoc(d.data())));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'withdrawals');
    }
  );
}

// ----------------- WALLET RESOLUTION & ADMIN ASSIGNMENT -----------------

export function resolveDepositAddressForUser(
  user: UserProfile,
  networkId: string,
  network?: CurrencyNetwork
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

  const configuredTemplate = network?.depositAddressTemplate?.trim() || '';
  const codeSuffix = (user.clientCode || user.id).slice(-4);

  if (network?.isCustomConfigured && configuredTemplate) {
    return {
      address: configuredTemplate,
      memo: `ID-${codeSuffix}`,
      isPersonal: false,
    };
  }

  const resolvedAddress =
    getMasterAddressForNetwork(networkId, configuredTemplate) || configuredTemplate;

  return {
    address: resolvedAddress,
    memo: `ID-${codeSuffix}`,
    isPersonal: false,
  };
}

export async function assignUserDepositWallet(params: {
  userId: string;
  networkId: string;
  address: string;
  memo?: string;
}): Promise<UserProfile | null> {
  const path = `users/${params.userId}`;
  try {
    const snap = await getDoc(doc(db, 'users', params.userId));
    if (!snap.exists()) return null;

    const user = mapUserDoc(snap.data());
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

    await updateDoc(doc(db, 'users', params.userId), {
      customDepositWallets: wallets,
      customDepositMemos: memos,
      updatedAt: serverTimestamp(),
    });

    return {
      ...user,
      customDepositWallets: wallets,
      customDepositMemos: memos,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ----------------- DEPOSITS -----------------

export async function createDeposit(
  userId: string,
  currencyId: string,
  networkId: string,
  amount: number,
  depositAddress: string,
  depositMemo?: string
): Promise<DepositTransaction> {
  const num = Math.floor(10000 + Math.random() * 90000);
  const id = `DEP-${num}-${Date.now().toString(36).slice(-4)}`;
  const path = `deposits/${id}`;

  const payload = stripUndefined({
    id,
    userId,
    currencyId,
    networkId,
    amount,
    depositAddress,
    depositMemo: depositMemo || undefined,
    status: 'pending' as const,
    createdAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'deposits', id), payload);
    return {
      id,
      userId,
      currencyId,
      networkId,
      amount,
      depositAddress,
      depositMemo,
      status: 'pending',
      createdAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitDepositForVerification(
  depositId: string,
  txHash?: string
): Promise<DepositTransaction | null> {
  const depPath = `deposits/${depositId}`;
  try {
    const depSnap = await getDoc(doc(db, 'deposits', depositId));
    if (!depSnap.exists()) return null;

    const dep = mapDepositDoc(depSnap.data());
    if (dep.status === 'confirmed' || dep.status === 'rejected') return dep;

    const submittedAt = Date.now();
    const cleanTx = txHash?.trim() || undefined;
    const payload = stripUndefined({
      status: 'awaiting_verification' as const,
      txHash: cleanTx,
      submittedAt,
    });

    await updateDoc(doc(db, 'deposits', depositId), payload);

    return {
      ...dep,
      status: 'awaiting_verification',
      txHash: cleanTx || dep.txHash,
      submittedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, depPath);
  }
}

export async function confirmDeposit(
  depositId: string,
  verifiedTxHash: string
): Promise<DepositTransaction | null> {
  const depPath = `deposits/${depositId}`;
  const cleanHash = verifiedTxHash.trim();
  if (cleanHash.length < 24) {
    throw new Error('Для автоматического подтверждения требуется подтверждённый хэш транзакции (TXID)');
  }
  try {
    const depSnap = await getDoc(doc(db, 'deposits', depositId));
    if (!depSnap.exists()) return null;

    const dep = mapDepositDoc(depSnap.data());
    if (dep.status === 'confirmed') return dep;

    await updateDoc(doc(db, 'deposits', depositId), {
      status: 'confirmed',
      txHash: cleanHash,
      confirmedAt: serverTimestamp(),
    });

    const userSnap = await getDoc(doc(db, 'users', dep.userId));
    if (userSnap.exists()) {
      const user = mapUserDoc(userSnap.data());
      const nextBalances = {
        ...user.balances,
        [dep.currencyId]: Number(user.balances[dep.currencyId] || 0) + dep.amount,
      };
      await updateDoc(doc(db, 'users', dep.userId), {
        balances: nextBalances,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...dep,
      status: 'confirmed',
      txHash: cleanHash,
      confirmedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, depPath);
  }
}

export async function adminApproveDeposit(
  depositId: string,
  adminNote?: string,
  customTxHash?: string
): Promise<{ success: boolean; deposit?: DepositTransaction; error?: string }> {
  const depPath = `deposits/${depositId}`;
  try {
    const depSnap = await getDoc(doc(db, 'deposits', depositId));
    if (!depSnap.exists()) {
      return { success: false, error: 'Заявка на депозит не найдена' };
    }
    const dep = mapDepositDoc(depSnap.data());
    if (dep.status === 'confirmed') {
      return { success: false, error: 'Этот депозит уже был зачислен ранее' };
    }
    if (dep.status === 'rejected') {
      return { success: false, error: 'Этот депозит уже был отклонён' };
    }

    const finalHash = customTxHash?.trim() || dep.txHash || generateTxHash(dep.networkId);
    const safeNote = adminNote?.trim().slice(0, 390) || undefined;

    await updateDoc(
      doc(db, 'deposits', depositId),
      stripUndefined({
        status: 'confirmed' as const,
        txHash: finalHash,
        adminNote: safeNote,
        confirmedAt: serverTimestamp(),
      })
    );

    const userSnap = await getDoc(doc(db, 'users', dep.userId));
    if (userSnap.exists()) {
      const user = mapUserDoc(userSnap.data());
      const nextBalances = {
        ...user.balances,
        [dep.currencyId]: Number(user.balances[dep.currencyId] || 0) + dep.amount,
      };
      await updateDoc(doc(db, 'users', dep.userId), {
        balances: nextBalances,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      success: true,
      deposit: {
        ...dep,
        status: 'confirmed',
        txHash: finalHash,
        adminNote: safeNote,
        confirmedAt: Date.now(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, depPath);
  }
}

export async function adminRejectDeposit(
  depositId: string,
  reason: string
): Promise<{ success: boolean; deposit?: DepositTransaction; error?: string }> {
  const depPath = `deposits/${depositId}`;
  const safeReason = reason.trim().slice(0, 390) || 'Поступление средств не подтверждено оператором';
  try {
    const depSnap = await getDoc(doc(db, 'deposits', depositId));
    if (!depSnap.exists()) {
      return { success: false, error: 'Заявка на депозит не найдена' };
    }
    const dep = mapDepositDoc(depSnap.data());
    if (dep.status === 'confirmed') {
      return { success: false, error: 'Нельзя отклонить уже зачисленный депозит' };
    }
    if (dep.status === 'rejected') {
      return { success: false, error: 'Депозит уже был отклонён ранее' };
    }

    await updateDoc(doc(db, 'deposits', depositId), {
      status: 'rejected',
      rejectionReason: safeReason,
    });

    return {
      success: true,
      deposit: {
        ...dep,
        status: 'rejected',
        rejectionReason: safeReason,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, depPath);
  }
}

export async function adminAdjustUserBalance(params: {
  userId: string;
  currencyId: string;
  mode: 'add' | 'subtract' | 'set';
  amount: number;
}): Promise<{
  success: boolean;
  previousBalance?: number;
  nextBalance?: number;
  delta?: number;
  error?: string;
}> {
  const path = `users/${params.userId}`;
  if (!Number.isFinite(params.amount) || params.amount < 0) {
    return { success: false, error: 'Укажите корректную неотрицательную сумму' };
  }
  try {
    const snap = await getDoc(doc(db, 'users', params.userId));
    if (!snap.exists()) {
      return { success: false, error: 'Пользователь не найден' };
    }
    const user = mapUserDoc(snap.data());
    const prev = Number(user.balances?.[params.currencyId] || 0);

    let nextVal = prev;
    if (params.mode === 'add') {
      nextVal = prev + params.amount;
    } else if (params.mode === 'subtract') {
      nextVal = Math.max(0, prev - params.amount);
    } else {
      nextVal = params.amount;
    }

    // Round to avoid floating point artifacts like 0.30000000000000004
    nextVal = Math.round(nextVal * 1e8) / 1e8;

    const nextBalances = {
      ...user.balances,
      [params.currencyId]: nextVal,
    };

    await updateDoc(doc(db, 'users', params.userId), {
      balances: nextBalances,
      updatedAt: serverTimestamp(),
    });

    return {
      success: true,
      previousBalance: prev,
      nextBalance: nextVal,
      delta: Math.round((nextVal - prev) * 1e8) / 1e8,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ----------------- WITHDRAWALS -----------------

export async function createWithdrawal(params: {
  userId: string;
  currencyId: string;
  networkId: string;
  bankName?: string;
  amount: number;
  fee: number;
  targetAddress: string;
  memo?: string;
}): Promise<{ success: boolean; withdrawal?: WithdrawalTransaction; error?: string }> {
  const { userId, currencyId, networkId, bankName, amount, fee, targetAddress, memo } = params;

  const user = await fetchUserProfile(userId);
  if (!user) {
    return { success: false, error: 'Пользователь не найден' };
  }

  if (user.withdrawalsFrozen) {
    return {
      success: false,
      error: `Выводы для вашего кабинета временно ограничены: ${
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

  const nextBalances = {
    ...user.balances,
    [currencyId]: currentBal - amount,
  };

  try {
    await updateDoc(doc(db, 'users', userId), {
      balances: nextBalances,
      updatedAt: serverTimestamp(),
    });

    const num = Math.floor(10000 + Math.random() * 90000);
    const id = `WTH-${num}-${Date.now().toString(36).slice(-4)}`;
    const now = Date.now();
    const cleanBank = bankName?.trim() || undefined;

    const payload = stripUndefined({
      id,
      userId,
      currencyId,
      networkId,
      bankName: cleanBank,
      amount,
      fee,
      receiveAmount,
      targetAddress,
      memo: memo || undefined,
      status: 'pending' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'withdrawals', id), payload);

    return {
      success: true,
      withdrawal: {
        id,
        userId,
        currencyId,
        networkId,
        bankName: cleanBank,
        amount,
        fee,
        receiveAmount,
        targetAddress,
        memo,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'withdrawals');
  }
}

// ----------------- ADMIN CONTROLS -----------------

export async function freezeUserWithdrawals(
  userId: string,
  reason: string,
  existingWithdrawals: WithdrawalTransaction[] = []
): Promise<void> {
  const now = Date.now();
  try {
    await updateDoc(doc(db, 'users', userId), {
      withdrawalsFrozen: true,
      freezeReason: reason,
      frozenAt: now,
      disputeOpen: true,
      disputeReason: `Заморозка выводов: ${reason}`,
      disputeOpenedAt: now,
      updatedAt: serverTimestamp(),
    });

    const pendingForUser = existingWithdrawals.filter(
      (w) => w.userId === userId && w.status === 'pending'
    );
    await Promise.all(
      pendingForUser.map((w) =>
        updateDoc(doc(db, 'withdrawals', w.id), {
          status: 'frozen_by_admin',
          freezeReason: reason,
          updatedAt: serverTimestamp(),
        })
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function unfreezeUserWithdrawals(
  userId: string,
  existingWithdrawals: WithdrawalTransaction[] = []
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId), {
      withdrawalsFrozen: false,
      freezeReason: deleteField(),
      frozenAt: deleteField(),
      disputeOpen: false,
      disputeReason: deleteField(),
      disputeOpenedAt: deleteField(),
      disputedWithdrawalId: deleteField(),
      updatedAt: serverTimestamp(),
    });

    const frozenForUser = existingWithdrawals.filter(
      (w) =>
        w.userId === userId &&
        (w.status === 'frozen_by_admin' || w.status === 'in_dispute')
    );
    await Promise.all(
      frozenForUser.map((w) =>
        updateDoc(doc(db, 'withdrawals', w.id), {
          status: 'pending',
          freezeReason: deleteField(),
          updatedAt: serverTimestamp(),
        })
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function freezeWithdrawalAndOpenDispute(
  withdrawalId: string,
  reason: string
): Promise<void> {
  const safeReason = reason.trim().slice(0, 390) || 'Проверка безопасности';
  try {
    const wSnap = await getDoc(doc(db, 'withdrawals', withdrawalId));
    if (!wSnap.exists()) return;
    const w = mapWithdrawalDoc(wSnap.data());

    await updateDoc(doc(db, 'withdrawals', withdrawalId), {
      status: 'in_dispute',
      freezeReason: safeReason,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'users', w.userId), {
      withdrawalsFrozen: true,
      freezeReason: safeReason,
      frozenAt: Date.now(),
      disputeOpen: true,
      disputeReason: safeReason,
      disputeOpenedAt: Date.now(),
      disputedWithdrawalId: withdrawalId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export async function submitDisputeReplacementAddress(params: {
  withdrawalId: string;
  newAddress: string;
  memo?: string;
  clientComment?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { withdrawalId, newAddress, memo, clientComment } = params;
  const cleanAddr = newAddress.trim();
  if (!cleanAddr) {
    return {
      success: false,
      error: 'Пожалуйста, введите новый адрес кошелька или номер карты',
    };
  }

  try {
    const wSnap = await getDoc(doc(db, 'withdrawals', withdrawalId));
    if (!wSnap.exists()) {
      return { success: false, error: 'Заявка на вывод не найдена' };
    }
    const w = mapWithdrawalDoc(wSnap.data());

    const wUpdates = stripUndefined({
      status: 'in_dispute',
      providedReplacementAddress: cleanAddr,
      providedReplacementMemo: memo?.trim() || undefined,
      clientDisputeComment:
        clientComment?.trim() || 'Клиент предоставил новый адрес кошелька для решения спора.',
      replacementSubmittedAt: Date.now(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'withdrawals', withdrawalId), wUpdates);

    await updateDoc(doc(db, 'users', w.userId), {
      disputeOpen: true,
      disputeReason: `Клиент предоставил новый адрес для вывода: ${cleanAddr.slice(0, 14)}...`,
      updatedAt: serverTimestamp(),
    });

    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export async function resolveDisputeAndManualPayout(params: {
  withdrawalId: string;
  resolutionNote: string;
  payoutAddress?: string;
  customTxHash?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { withdrawalId, resolutionNote, payoutAddress, customTxHash } = params;
  const safeNote = resolutionNote.trim().slice(0, 390);
  try {
    const wSnap = await getDoc(doc(db, 'withdrawals', withdrawalId));
    if (!wSnap.exists()) {
      return { success: false, error: 'Заявка на вывод не найдена' };
    }
    const w = mapWithdrawalDoc(wSnap.data());

    let nextTargetAddress = w.targetAddress;
    let originalTargetAddress: string | undefined;

    if (payoutAddress && payoutAddress.trim() && payoutAddress.trim() !== w.targetAddress) {
      originalTargetAddress = w.targetAddress;
      nextTargetAddress = payoutAddress.trim();
    } else if (w.providedReplacementAddress) {
      originalTargetAddress = w.targetAddress;
      nextTargetAddress = w.providedReplacementAddress;
    }

    const txHash = customTxHash || generateTxHash(w.networkId);

    const wUpdates = stripUndefined({
      targetAddress: nextTargetAddress,
      originalTargetAddress,
      status: 'completed',
      resolvedByAdmin: true,
      resolvedAt: Date.now(),
      disputeResolutionNote: safeNote || 'Выплата одобрена вручную.',
      payoutTxHash: txHash,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'withdrawals', withdrawalId), wUpdates);

    await updateDoc(doc(db, 'users', w.userId), {
      disputeOpen: false,
      disputeReason: deleteField(),
      disputeOpenedAt: deleteField(),
      disputedWithdrawalId: deleteField(),
      withdrawalsFrozen: false,
      freezeReason: deleteField(),
      frozenAt: deleteField(),
      updatedAt: serverTimestamp(),
    });

    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export async function rejectWithdrawalAndRefund(
  withdrawalId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  const safeReason = reason.trim().slice(0, 390) || 'Отклонено службой безопасности';
  try {
    const wSnap = await getDoc(doc(db, 'withdrawals', withdrawalId));
    if (!wSnap.exists()) {
      return { success: false, error: 'Заявка на вывод не найдена' };
    }
    const w = mapWithdrawalDoc(wSnap.data());
    if (w.status === 'completed' || w.status === 'rejected') {
      return {
        success: false,
        error:
          w.status === 'completed'
            ? 'Нельзя отклонить уже выполненную выплату'
            : 'Средства по этой заявке уже были возвращены ранее',
      };
    }

    await updateDoc(doc(db, 'withdrawals', withdrawalId), {
      status: 'rejected',
      freezeReason: safeReason,
      updatedAt: serverTimestamp(),
    });

    const user = await fetchUserProfile(w.userId);
    if (user) {
      const nextBalances = {
        ...user.balances,
        [w.currencyId]: Number(user.balances?.[w.currencyId] || 0) + w.amount,
      };
      const userUpdates: Record<string, unknown> = {
        balances: nextBalances,
        updatedAt: serverTimestamp(),
      };
      if (user.disputedWithdrawalId === withdrawalId || w.status === 'in_dispute' || w.status === 'frozen_by_admin') {
        userUpdates.disputeOpen = false;
        userUpdates.disputeReason = deleteField();
        userUpdates.disputeOpenedAt = deleteField();
        userUpdates.disputedWithdrawalId = deleteField();
        userUpdates.withdrawalsFrozen = false;
        userUpdates.freezeReason = deleteField();
        userUpdates.frozenAt = deleteField();
      }
      await updateDoc(doc(db, 'users', w.userId), userUpdates);
    }

    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}
