import { auth } from '../firebase';
import type { TelegramNotifyEventType } from '../../server/telegramDispatcher';

export interface TelegramConfigStatus {
  ok: boolean;
  configured: boolean;
  hasBotToken?: boolean;
  hasAdminChatId?: boolean;
}

export interface TelegramDispatchResponse {
  ok: boolean;
  configured: boolean;
  delivered?: boolean;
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

export async function fetchTelegramStatus(): Promise<TelegramConfigStatus> {
  try {
    const res = await fetch('/api/telegram/status', { method: 'GET' });
    if (!res.ok) {
      return { ok: false, configured: false };
    }
    return (await res.json()) as TelegramConfigStatus;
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
    const res = await fetch('/api/telegram/notify', {
      method: 'POST',
      headers,
      body: JSON.stringify({ type, data }),
    });
    return (await res.json()) as TelegramDispatchResponse;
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
    const res = await fetch('/api/telegram/notify', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'client_status_update',
        clientChatId: params.clientChatId.trim(),
        data: { kind: params.kind, ...params.data },
      }),
    });
    return (await res.json()) as TelegramDispatchResponse;
  } catch (err) {
    return {
      ok: false,
      configured: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
