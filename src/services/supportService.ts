import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, tsToMillis } from '../firebase';

export interface SupportMessage {
  id: string;
  sender: 'user' | 'operator' | 'system';
  text: string;
  timestamp: number;
}

export interface SupportThread {
  id: string;
  userId: string;
  userLogin: string;
  userName: string;
  status: 'open' | 'resolved';
  lastMessageText?: string;
  unreadByAdmin: number;
  unreadByUser: number;
  updatedAt: number;
  messages: SupportMessage[];
}

export const SUPPORT_UPDATED_EVENT = 'kryptonex-support-updated';

function mapThreadHeader(raw: Record<string, unknown>, messages: SupportMessage[] = []): SupportThread {
  return {
    id: String(raw.id || ''),
    userId: String(raw.userId || raw.id || ''),
    userLogin: String(raw.userLogin || 'user'),
    userName: String(raw.userName || 'Клиент'),
    status: raw.status === 'resolved' ? 'resolved' : 'open',
    lastMessageText: raw.lastMessageText ? String(raw.lastMessageText) : undefined,
    unreadByAdmin: Number(raw.unreadByAdmin || 0),
    unreadByUser: Number(raw.unreadByUser || 0),
    updatedAt: tsToMillis(raw.updatedAt),
    messages,
  };
}

function mapMessageDoc(raw: Record<string, unknown>): SupportMessage {
  const sender = raw.sender === 'operator' || raw.sender === 'system' ? raw.sender : 'user';
  return {
    id: String(raw.id || ''),
    sender,
    text: String(raw.text || ''),
    timestamp: tsToMillis(raw.createdAt),
  };
}

export async function ensureSupportThread(params: {
  userId: string;
  userLogin: string;
  userName: string;
}): Promise<void> {
  const threadRef = doc(db, 'supportThreads', params.userId);
  try {
    const snap = await getDoc(threadRef);
    if (!snap.exists()) {
      await setDoc(threadRef, {
        id: params.userId,
        userId: params.userId,
        userLogin: params.userLogin || 'user',
        userName: params.userName || 'Клиент',
        status: 'open',
        unreadByAdmin: 0,
        unreadByUser: 0,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `supportThreads/${params.userId}`);
  }
}

export function subscribeSupportThreadMessages(
  threadId: string,
  onMessages: (messages: SupportMessage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'supportThreads', threadId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onMessages(snap.docs.map((d) => mapMessageDoc(d.data())));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, `supportThreads/${threadId}/messages`);
    }
  );
}

export function subscribeSupportThreadHeader(
  threadId: string,
  onHeader: (thread: SupportThread | null) => void,
  onError?: (err: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'supportThreads', threadId),
    (snap) => {
      if (!snap.exists()) {
        onHeader(null);
      } else {
        onHeader(mapThreadHeader(snap.data()));
      }
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, `supportThreads/${threadId}`);
    }
  );
}

export function subscribeAllSupportThreadsForAdmin(
  onThreads: (threads: SupportThread[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'supportThreads'),
    orderBy('updatedAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onThreads(snap.docs.map((d) => mapThreadHeader(d.data())));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'supportThreads');
    }
  );
}

export async function sendSupportMessage(params: {
  userId: string;
  userLogin: string;
  userName: string;
  sender: 'user' | 'operator' | 'system';
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim();
  if (!cleanText) return;

  const threadRef = doc(db, 'supportThreads', params.userId);
  try {
    await ensureSupportThread({
      userId: params.userId,
      userLogin: params.userLogin,
      userName: params.userName,
    });

    const msgId = `msg-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const msgRef = doc(db, 'supportThreads', params.userId, 'messages', msgId);

    await setDoc(msgRef, {
      id: msgId,
      sender: params.sender,
      text: cleanText.slice(0, 2000),
      createdAt: serverTimestamp(),
    });

    const headerUpdate: Record<string, unknown> = {
      userLogin: (params.userLogin || 'user').slice(0, 48),
      userName: (params.userName || 'Клиент').slice(0, 80),
      lastMessageText: cleanText.slice(0, 500),
      status: 'open',
      updatedAt: serverTimestamp(),
    };

    if (params.sender === 'user') {
      headerUpdate.unreadByAdmin = increment(1);
    } else if (params.sender === 'operator') {
      headerUpdate.unreadByUser = increment(1);
    }

    await updateDoc(threadRef, headerUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `supportThreads/${params.userId}/messages`);
  }
}

export async function markThreadReadByAdmin(userId: string): Promise<void> {
  try {
    const ref = doc(db, 'supportThreads', userId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    if ((snap.data().unreadByAdmin || 0) === 0) return;
    await updateDoc(ref, {
      unreadByAdmin: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportThreads/${userId}`);
  }
}

export async function markThreadReadByUser(userId: string): Promise<void> {
  try {
    const ref = doc(db, 'supportThreads', userId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    if ((snap.data().unreadByUser || 0) === 0) return;
    await updateDoc(ref, {
      unreadByUser: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportThreads/${userId}`);
  }
}

export async function toggleThreadResolved(userId: string, nextStatus: 'open' | 'resolved'): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportThreads', userId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportThreads/${userId}`);
  }
}
