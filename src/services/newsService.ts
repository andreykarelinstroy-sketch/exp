import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, stripUndefined, tsToMillis } from '../firebase';

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  tag: string;
  ctaLabel?: string;
  fromCurrencyId?: string;
  toCurrencyId?: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
  isDefaultSeed?: boolean;
}

export const DEFAULT_ECR_NEWS_ID = 'ecr-exchange-launch';
export const DEFAULT_SBP_NEWS_ID = 'instant-sbp-payouts';

export const DEFAULT_NEWS_ITEMS: NewsItem[] = [
  {
    id: DEFAULT_ECR_NEWS_ID,
    title: 'Добавлен мгновенный обмен ecurrency (ECR)',
    summary:
      'Теперь на платформе доступен прямой обмен, пополнение и вывод монеты ECR по актуальному курсу без скрытых комиссий. Заявки обрабатываются круглосуточно за 2–5 минут.',
    tag: 'Новое направление',
    ctaLabel: 'Обменять ECR',
    fromCurrencyId: 'ecr',
    toCurrencyId: 'usdt',
    active: true,
    createdAt: 1765152000000,
    updatedAt: 1765152000000,
    isDefaultSeed: true,
  },
  {
    id: DEFAULT_SBP_NEWS_ID,
    title: 'Авто-выплаты на карты РФ, СБП и USDT TRC-20',
    summary:
      'Синхронизация рыночных курсов в реальном времени, фиксированные и плавающие тарифы, а также встроенный AML-контроль транзакций без задержек.',
    tag: 'Сервис 24/7',
    ctaLabel: 'Перейти к обмену',
    fromCurrencyId: 'usdt',
    toCurrencyId: 'rub',
    active: true,
    createdAt: 1765148400000,
    updatedAt: 1765148400000,
    isDefaultSeed: true,
  },
];

function mapNewsDoc(raw: Record<string, unknown>): NewsItem {
  return {
    id: String(raw.id || ''),
    title: String(raw.title || ''),
    summary: String(raw.summary || ''),
    tag: String(raw.tag || 'Новость'),
    ctaLabel: raw.ctaLabel ? String(raw.ctaLabel) : undefined,
    fromCurrencyId: raw.fromCurrencyId ? String(raw.fromCurrencyId) : undefined,
    toCurrencyId: raw.toCurrencyId ? String(raw.toCurrencyId) : undefined,
    active: raw.active !== false,
    createdAt: tsToMillis(raw.createdAt),
    updatedAt: tsToMillis(raw.updatedAt),
  };
}

export function subscribeNewsItems(
  onUpdate: (items: NewsItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'news'), orderBy('createdAt', 'desc'), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => mapNewsDoc(d.data())));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'news');
    }
  );
}

export function mergeNewsWithDefaults(cloudItems: NewsItem[]): NewsItem[] {
  const byId = new Map<string, NewsItem>();
  cloudItems.forEach((item) => {
    if (item.id) byId.set(item.id, item);
  });

  DEFAULT_NEWS_ITEMS.forEach((seed) => {
    if (!byId.has(seed.id)) {
      byId.set(seed.id, seed);
    }
  });

  return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveNewsItem(params: {
  id?: string;
  title: string;
  summary: string;
  tag: string;
  ctaLabel?: string;
  fromCurrencyId?: string;
  toCurrencyId?: string;
  active: boolean;
}): Promise<NewsItem> {
  const rawId = params.id?.trim() || `news-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);

  const cleanTitle = params.title.trim().slice(0, 160);
  const cleanSummary = params.summary.trim().slice(0, 600);
  const cleanTag = (params.tag.trim() || 'Новость').slice(0, 40);
  const cleanCta = params.ctaLabel?.trim().slice(0, 48) || undefined;
  const cleanFrom = params.fromCurrencyId?.trim().slice(0, 32) || undefined;
  const cleanTo = params.toCurrencyId?.trim().slice(0, 32) || undefined;

  if (!cleanId || !cleanTitle || !cleanSummary) {
    throw new Error('Заполните заголовок и текст новости.');
  }

  const docRef = doc(db, 'news', cleanId);
  const path = `news/${cleanId}`;

  try {
    const existingSnap = await getDoc(docRef);
    const now = Date.now();

    if (existingSnap.exists()) {
      const updates = stripUndefined({
        id: cleanId,
        title: cleanTitle,
        summary: cleanSummary,
        tag: cleanTag,
        ctaLabel: cleanCta,
        fromCurrencyId: cleanFrom,
        toCurrencyId: cleanTo,
        active: Boolean(params.active),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(docRef, updates);
      return {
        id: cleanId,
        title: cleanTitle,
        summary: cleanSummary,
        tag: cleanTag,
        ctaLabel: cleanCta,
        fromCurrencyId: cleanFrom,
        toCurrencyId: cleanTo,
        active: Boolean(params.active),
        createdAt: tsToMillis(existingSnap.data().createdAt) || now,
        updatedAt: now,
      };
    } else {
      const payload = stripUndefined({
        id: cleanId,
        title: cleanTitle,
        summary: cleanSummary,
        tag: cleanTag,
        ctaLabel: cleanCta,
        fromCurrencyId: cleanFrom,
        toCurrencyId: cleanTo,
        active: Boolean(params.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(docRef, payload);
      return {
        id: cleanId,
        title: cleanTitle,
        summary: cleanSummary,
        tag: cleanTag,
        ctaLabel: cleanCta,
        fromCurrencyId: cleanFrom,
        toCurrencyId: cleanTo,
        active: Boolean(params.active),
        createdAt: now,
        updatedAt: now,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteNewsItem(newsItem: NewsItem): Promise<void> {
  const path = `news/${newsItem.id}`;
  try {
    const isDefaultSeed = DEFAULT_NEWS_ITEMS.some((seed) => seed.id === newsItem.id);
    if (isDefaultSeed) {
      await saveNewsItem({
        id: newsItem.id,
        title: newsItem.title,
        summary: newsItem.summary,
        tag: newsItem.tag,
        ctaLabel: newsItem.ctaLabel,
        fromCurrencyId: newsItem.fromCurrencyId,
        toCurrencyId: newsItem.toCurrencyId,
        active: false,
      });
      return;
    }
    await deleteDoc(doc(db, 'news', newsItem.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
