import { auth } from '../firebase';
import type { TelegramNotifyEventType } from '../../server/telegramDispatcher';

export interface TelegramConfigStatus {
  ok: boolean;
  configured: boolean;
  hasBotToken?: boolean;
  hasAdminChatId?: boolean;
  adminChatCount?: number;
}

export interface TelegramDispatchResponse {
  ok: boolean;
  configured: boolean;
  delivered?: boolean;
  deliveredCount?: number;
  totalTargets?: number;
  reason?: string;
  error?: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Guest request proceeds without Bearer token
  }
  return headers;
}

async function fetchJsonWithNetlifyFallback<T>(
  apiPath: string,
  netlifyFnPath: string,
  init: RequestInit
): Promise<{ status: number; data: T | null; rawText?: string }> {
  const tryFetch = async (url: string) => {
    const res = await fetch(url, init);
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    if (contentType.includes('application/json') || text.trim().startsWith('{')) {
      try {
        return {
          status: res.status,
          isJson: true,
          data: JSON.parse(text) as T,
          rawText: text,
        };
      } catch {
        return { status: res.status, isJson: false, data: null, rawText: text };
      }
    }
    return { status: res.status, isJson: false, data: null, rawText: text };
  };

  const primary = await tryFetch(apiPath);
  if (primary.isJson && primary.status !== 404) {
    return { status: primary.status, data: primary.data, rawText: primary.rawText };
  }

  // Fallback directly to Netlify Function endpoint if rewrite didn't match
  const fallback = await tryFetch(netlifyFnPath);
  return {
    status: fallback.status,
    data: fallback.data,
    rawText: fallback.rawText || primary.rawText,
  };
}

export async function fetchTelegramStatus(): Promise<TelegramConfigStatus> {
  try {
    const res = await fetchJsonWithNetlifyFallback<TelegramConfigStatus>(
      '/api/telegram/status',
      '/.netlify/functions/telegram-status',
      { method: 'GET' }
    );
    if (!res.data || res.status >= 400) {
      return { ok: false, configured: false };
    }
    return res.data;
  } catch {
    return { ok: false, configured: false };
  }
}

export async function notifyTelegramAdmin(
  type: Exclude<TelegramNotifyEventType, 'client_status_update'>,
  data: Record<string, unknown> = {}
): Promise<TelegramDispatchResponse> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetchJsonWithNetlifyFallback<TelegramDispatchResponse>(
      '/api/telegram/notify',
      '/.netlify/functions/telegram-notify',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ type, data }),
      }
    );

    if (!res.data) {
      return {
        ok: false,
        configured: false,
        error: `Сервер вернул некорректный ответ (HTTP ${res.status}). Проверьте деплой Netlify Functions.`,
      };
    }
    if (!res.data.ok && res.data.error) {
      console.warn(`[Telegram notify:${type}]`, res.data.error);
    }
    return res.data;
  } catch (err) {
    return {
      ok: false,
      configured: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function notifyTelegramClient(params: {
  clientChatId?: string;
  kind:
    | 'deposit_approved'
    | 'deposit_rejected'
    | 'withdrawal_frozen'
    | 'withdrawal_unfrozen'
    | 'withdrawal_completed'
    | 'withdrawal_rejected'
    | 'balance_adjusted'
    | 'support_reply';
  data: Record<string, unknown>;
}): Promise<TelegramDispatchResponse> {
  if (!params.clientChatId || !/^-?\d{5,20}$/.test(params.clientChatId.trim())) {
    return { ok: true, configured: true, delivered: false, reason: 'No client chat ID' };
  }

  try {
    const headers = await getAuthHeaders();
    const res = await fetchJsonWithNetlifyFallback<TelegramDispatchResponse>(
      '/api/telegram/notify',
      '/.netlify/functions/telegram-notify',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type: 'client_status_update',
          clientChatId: params.clientChatId.trim(),
          data: { kind: params.kind, ...params.data },
        }),
      }
    );
    if (!res.data) {
      return {
        ok: false,
        configured: false,
        error: `Сервер вернул некорректный ответ (HTTP ${res.status}).`,
      };
    }
    return res.data;
  } catch (err) {
    return {
      ok: false,
      configured: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
