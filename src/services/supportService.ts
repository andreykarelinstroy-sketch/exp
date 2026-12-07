export interface SupportMessage {
  id: string;
  sender: 'user' | 'operator' | 'system';
  text: string;
  timestamp: number;
}

export interface SupportThread {
  id: string; // same as userId or guest session id
  userId: string;
  userLogin: string;
  userName: string;
  status: 'open' | 'resolved';
  unreadByAdmin: number;
  unreadByUser: number;
  updatedAt: number;
  messages: SupportMessage[];
}

const SUPPORT_THREADS_KEY = 'kryptonex_support_threads_v1';
const GUEST_CHAT_ID_KEY = 'kryptonex_guest_chat_id_v1';
export const SUPPORT_UPDATED_EVENT = 'kryptonex-support-updated';

const SEED_THREADS: SupportThread[] = [
  {
    id: 'UID-419205',
    userId: 'UID-419205',
    userLogin: 'vlad_trader',
    userName: 'Владислав Смирнов',
    status: 'open',
    unreadByAdmin: 1,
    unreadByUser: 0,
    updatedAt: Date.now() - 45 * 60 * 1000,
    messages: [
      {
        id: 'msg-seed-1',
        sender: 'operator',
        text: 'Здравствуйте! Ваш вывод WTH-39201 приостановлен для подтверждения чистоты кошелька. Укажите, пожалуйста, резервный адрес.',
        timestamp: Date.now() - 120 * 60 * 1000,
      },
      {
        id: 'msg-seed-2',
        sender: 'user',
        text: 'Добрый день! Отправил новый адрес TRC-20 в кабинете и приложил пояснение по бирже OKX. Подскажите, когда будет проверка?',
        timestamp: Date.now() - 45 * 60 * 1000,
      },
    ],
  },
];

export function getOrCreateGuestChatId(): string {
  try {
    let id = localStorage.getItem(GUEST_CHAT_ID_KEY);
    if (!id) {
      id = `GUEST-${Math.floor(1000 + Math.random() * 9000)}`;
      localStorage.setItem(GUEST_CHAT_ID_KEY, id);
    }
    return id;
  } catch {
    return 'GUEST-1001';
  }
}

export function getAllSupportThreads(): SupportThread[] {
  try {
    const raw = localStorage.getItem(SUPPORT_THREADS_KEY);
    if (!raw) {
      localStorage.setItem(SUPPORT_THREADS_KEY, JSON.stringify(SEED_THREADS));
      return SEED_THREADS;
    }
    const parsed: SupportThread[] = JSON.parse(raw);
    return parsed.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return SEED_THREADS;
  }
}

function saveAllSupportThreads(threads: SupportThread[]): void {
  try {
    localStorage.setItem(SUPPORT_THREADS_KEY, JSON.stringify(threads));
    window.dispatchEvent(new CustomEvent(SUPPORT_UPDATED_EVENT));
  } catch (e) {
    console.error('Failed to save support threads', e);
  }
}

export function getOrCreateThreadForParticipant(params: {
  userId: string;
  userLogin: string;
  userName: string;
}): SupportThread {
  const threads = getAllSupportThreads();
  const existing = threads.find((t) => t.userId === params.userId);
  if (existing) {
    if (existing.userLogin !== params.userLogin || existing.userName !== params.userName) {
      existing.userLogin = params.userLogin;
      existing.userName = params.userName;
      saveAllSupportThreads(threads);
    }
    return existing;
  }

  const created: SupportThread = {
    id: params.userId,
    userId: params.userId,
    userLogin: params.userLogin,
    userName: params.userName,
    status: 'open',
    unreadByAdmin: 0,
    unreadByUser: 0,
    updatedAt: Date.now(),
    messages: [
      {
        id: `msg-welcome-${Date.now()}`,
        sender: 'operator',
        text: 'Здравствуйте! Вы подключены к прямому чату с дежурным оператором KryptonEX. Задайте вопрос или запросите персональный адрес для пополнения.',
        timestamp: Date.now(),
      },
    ],
  };

  saveAllSupportThreads([created, ...threads]);
  return created;
}

export function sendSupportMessage(params: {
  userId: string;
  userLogin: string;
  userName: string;
  sender: 'user' | 'operator' | 'system';
  text: string;
}): SupportThread {
  const cleanText = params.text.trim();
  const threads = getAllSupportThreads();
  let idx = threads.findIndex((t) => t.userId === params.userId);

  if (idx === -1) {
    getOrCreateThreadForParticipant({
      userId: params.userId,
      userLogin: params.userLogin,
      userName: params.userName,
    });
    const reloaded = getAllSupportThreads();
    idx = reloaded.findIndex((t) => t.userId === params.userId);
    threads.splice(0, threads.length, ...reloaded);
  }

  const thread = threads[idx];
  const msg: SupportMessage = {
    id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    sender: params.sender,
    text: cleanText,
    timestamp: Date.now(),
  };

  thread.messages.push(msg);
  thread.updatedAt = msg.timestamp;
  thread.status = 'open';
  thread.userLogin = params.userLogin || thread.userLogin;
  thread.userName = params.userName || thread.userName;

  if (params.sender === 'user') {
    thread.unreadByAdmin += 1;
  } else if (params.sender === 'operator') {
    thread.unreadByUser += 1;
  }

  threads[idx] = thread;
  saveAllSupportThreads(threads);
  return thread;
}

export function markThreadReadByAdmin(userId: string): void {
  const threads = getAllSupportThreads();
  const idx = threads.findIndex((t) => t.userId === userId);
  if (idx === -1 || threads[idx].unreadByAdmin === 0) return;
  threads[idx].unreadByAdmin = 0;
  saveAllSupportThreads(threads);
}

export function markThreadReadByUser(userId: string): void {
  const threads = getAllSupportThreads();
  const idx = threads.findIndex((t) => t.userId === userId);
  if (idx === -1 || threads[idx].unreadByUser === 0) return;
  threads[idx].unreadByUser = 0;
  saveAllSupportThreads(threads);
}

export function toggleThreadResolved(userId: string): void {
  const threads = getAllSupportThreads();
  const idx = threads.findIndex((t) => t.userId === userId);
  if (idx === -1) return;
  threads[idx].status = threads[idx].status === 'open' ? 'resolved' : 'open';
  saveAllSupportThreads(threads);
}

export function getTotalUnreadForAdmin(): number {
  return getAllSupportThreads().reduce((sum, t) => sum + (t.unreadByAdmin || 0), 0);
}
