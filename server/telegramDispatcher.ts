import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const ADMIN_EMAIL = 'andreykarelinstroy@gmail.com';
const FIREBASE_API_KEY =
  process.env.FIREBASE_WEB_API_KEY || firebaseConfig.apiKey;

export type TelegramNotifyEventType =
  | 'support_message'
  | 'deposit_submitted'
  | 'withdrawal_created'
  | 'dispute_address'
  | 'order_created'
  | 'order_paid'
  | 'test_admin'
  | 'client_status_update';

export interface TelegramNotifyRequestBody {
  type: TelegramNotifyEventType;
  clientChatId?: string;
  data?: Record<string, unknown>;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export interface DispatchResult {
  status: number;
  body: {
    ok: boolean;
    configured: boolean;
    delivered?: boolean;
    reason?: string;
    error?: string;
  };
}

function escapeHtml(val: unknown, maxLen = 350): string {
  const str = String(val ?? '').trim().slice(0, maxLen);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getEnvConfig(): { botToken: string; adminChatId: string; configured: boolean } {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const adminChatId = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
  return {
    botToken,
    adminChatId,
    configured: Boolean(botToken && adminChatId),
  };
}

export function getTelegramConfigStatus(): {
  ok: true;
  configured: boolean;
  hasBotToken: boolean;
  hasAdminChatId: boolean;
} {
  const { botToken, adminChatId, configured } = getEnvConfig();
  return {
    ok: true,
    configured,
    hasBotToken: Boolean(botToken),
    hasAdminChatId: Boolean(adminChatId),
  };
}

export async function verifyFirebaseIdToken(
  authHeader?: string | null
): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!res.ok) return null;
    const json = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };
    const user = json.users?.[0];
    if (!user?.localId) return null;

    const email = (user.email || '').trim();
    const emailVerified = Boolean(user.emailVerified);
    const isAdmin =
      email.toLowerCase() === ADMIN_EMAIL.toLowerCase() && emailVerified;

    return {
      uid: user.localId,
      email,
      emailVerified,
      isAdmin,
    };
  } catch {
    return null;
  }
}

async function sendTelegramBotMessage(
  botToken: string,
  chatId: string,
  htmlText: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: htmlText,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      }
    );

    const payload = (await res.json()) as {
      ok?: boolean;
      description?: string;
    };
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        error: payload.description || `Telegram API HTTP ${res.status}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Telegram network error',
    };
  }
}

function formatAdminNotificationText(
  type: TelegramNotifyEventType,
  d: Record<string, unknown>,
  verifiedUser: VerifiedFirebaseUser | null
): string | null {
  switch (type) {
    case 'test_admin': {
      return [
        '✅ <b>KryptonEX · Тест Telegram-уведомлений</b>',
        '',
        'Подключение бота и операторского терминала активно.',
        verifiedUser?.email
          ? `Администратор: <code>${escapeHtml(verifiedUser.email)}</code>`
          : '',
        `Время: <code>${new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })} (МСК)</code>`,
      ]
        .filter(Boolean)
        .join('\n');
    }

    case 'support_message': {
      const login = escapeHtml(d.userLogin || 'client', 48);
      const clientCode = escapeHtml(d.clientCode || verifiedUser?.uid || '-', 48);
      const text = escapeHtml(d.text || '', 800);
      return [
        '💬 <b>Новое сообщение в поддержке</b>',
        `Клиент: <b>@${login}</b> (<code>${clientCode}</code>)`,
        '',
        text ? `«${text}»` : 'Открыто новое обращение.',
      ].join('\n');
    }

    case 'deposit_submitted': {
      const id = escapeHtml(d.depositId || '-', 64);
      const login = escapeHtml(d.userLogin || 'client', 48);
      const clientCode = escapeHtml(d.clientCode || '-', 48);
      const amount = escapeHtml(d.amount || '0', 32);
      const currency = escapeHtml(d.currencySymbol || d.currencyId || '', 24);
      const network = escapeHtml(d.networkName || d.networkId || '', 64);
      const txHash = d.txHash ? escapeHtml(d.txHash, 140) : '';
      return [
        '💰 <b>Пополнение ожидает проверки!</b>',
        `Заявка: <code>${id}</code>`,
        `Клиент: <b>@${login}</b> (<code>${clientCode}</code>)`,
        `Сумма: <b>${amount} ${currency}</b>`,
        `Сеть: ${network}`,
        txHash ? `TXID: <code>${txHash}</code>` : 'Способ: клиент нажал «Средства отправлены»',
      ].join('\n');
    }

    case 'withdrawal_created': {
      const id = escapeHtml(d.withdrawalId || '-', 64);
      const login = escapeHtml(d.userLogin || 'client', 48);
      const clientCode = escapeHtml(d.clientCode || '-', 48);
      const amount = escapeHtml(d.amount || '0', 32);
      const currency = escapeHtml(d.currencySymbol || d.currencyId || '', 24);
      const network = escapeHtml(d.networkName || d.networkId || '', 64);
      const bank = d.bankName ? escapeHtml(d.bankName, 64) : '';
      const target = escapeHtml(d.targetAddress || '-', 160);
      return [
        '📤 <b>Новая заявка на вывод средств</b>',
        `Заявка: <code>${id}</code>`,
        `Клиент: <b>@${login}</b> (<code>${clientCode}</code>)`,
        `Сумма: <b>${amount} ${currency}</b> (${network})`,
        bank ? `Банк РФ: <b>${bank}</b>` : '',
        `Реквизиты: <code>${target}</code>`,
      ]
        .filter(Boolean)
        .join('\n');
    }

    case 'dispute_address': {
      const id = escapeHtml(d.withdrawalId || '-', 64);
      const login = escapeHtml(d.userLogin || 'client', 48);
      const addr = escapeHtml(d.newAddress || '-', 160);
      const comment = d.comment ? escapeHtml(d.comment, 300) : '';
      return [
        '⚖️ <b>Клиент отправил новые реквизиты по спору</b>',
        `Заявка: <code>${id}</code> · @${login}`,
        `Новый адрес: <code>${addr}</code>`,
        comment ? `Комментарий: ${comment}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    case 'order_created': {
      const id = escapeHtml(d.orderId || '-', 64);
      const fromAmount = escapeHtml(d.fromAmount || '0', 32);
      const fromSym = escapeHtml(d.fromSymbol || '', 20);
      const toAmount = escapeHtml(d.toAmount || '0', 32);
      const toSym = escapeHtml(d.toSymbol || '', 20);
      const bank = d.recipientBankName ? escapeHtml(d.recipientBankName, 64) : '';
      const target = escapeHtml(d.recipientAddress || '-', 160);
      const who = d.userLogin
        ? `@${escapeHtml(d.userLogin, 48)}`
        : 'Гость сайта';
      return [
        '🔄 <b>Новая заявка на обмен</b>',
        `Номер: <code>${id}</code> · ${who}`,
        `Направление: <b>${fromAmount} ${fromSym} → ${toAmount} ${toSym}</b>`,
        bank ? `Банк получателя: <b>${bank}</b>` : '',
        `Реквизиты: <code>${target}</code>`,
      ]
        .filter(Boolean)
        .join('\n');
    }

    case 'order_paid': {
      const id = escapeHtml(d.orderId || '-', 64);
      const fromAmount = escapeHtml(d.fromAmount || '0', 32);
      const fromSym = escapeHtml(d.fromSymbol || '', 20);
      const toSym = escapeHtml(d.toSymbol || '', 20);
      return [
        '⚡ <b>Клиент отметил оплату по обмену</b>',
        `Номер: <code>${id}</code>`,
        `Сумма: <b>${fromAmount} ${fromSym} → ${toSym}</b>`,
      ].join('\n');
    }

    default:
      return null;
  }
}

function formatClientNotificationText(d: Record<string, unknown>): string | null {
  const kind = String(d.kind || '');
  switch (kind) {
    case 'deposit_approved': {
      const amount = escapeHtml(d.amount || '0', 32);
      const symbol = escapeHtml(d.symbol || '', 20);
      const id = escapeHtml(d.refId || '-', 64);
      const note = d.note ? escapeHtml(d.note, 300) : '';
      return [
        '✅ <b>Депозит подтверждён и зачислен</b>',
        `Заявка: <code>${id}</code>`,
        `На баланс зачислено: <b>+${amount} ${symbol}</b>`,
        note ? `Комментарий оператора: ${note}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    case 'deposit_rejected': {
      const amount = escapeHtml(d.amount || '0', 32);
      const symbol = escapeHtml(d.symbol || '', 20);
      const id = escapeHtml(d.refId || '-', 64);
      const reason = escapeHtml(d.reason || 'Перевод не найден или отклонён.', 350);
      return [
        '❌ <b>Заявка на пополнение отклонена</b>',
        `Заявка: <code>${id}</code> (${amount} ${symbol})`,
        `Причина: ${reason}`,
      ].join('\n');
    }

    case 'withdrawal_frozen': {
      const id = escapeHtml(d.refId || '-', 64);
      const reason = escapeHtml(d.reason || 'Проверка безопасности.', 350);
      return [
        '⚠️ <b>Вывод средств временно приостановлен</b>',
        id !== '-' ? `Заявка: <code>${id}</code>` : '',
        `Причина: ${reason}`,
        '',
        'Вы можете указать резервные реквизиты или связаться с оператором в личном кабинете.',
      ]
        .filter(Boolean)
        .join('\n');
    }

    case 'withdrawal_unfrozen': {
      return [
        '🔓 <b>Вывод средств разблокирован</b>',
        '',
        'Ограничения по вашему кабинету сняты, вывод средств снова доступен в обычном режиме.',
      ].join('\n');
    }

    case 'withdrawal_completed': {
      const id = escapeHtml(d.refId || '-', 64);
      const amount = escapeHtml(d.amount || '0', 32);
      const symbol = escapeHtml(d.symbol || '', 20);
      const addr = escapeHtml(d.address || '-', 160);
      const note = d.note ? escapeHtml(d.note, 300) : '';
      return [
        '✅ <b>Вывод средств выполнен!</b>',
        `Заявка: <code>${id}</code>`,
        `Сумма выплаты: <b>${amount} ${symbol}</b>`,
        `Реквизиты: <code>${addr}</code>`,
        note ? `Комментарий: ${note}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    case 'withdrawal_rejected': {
      const id = escapeHtml(d.refId || '-', 64);
      const amount = escapeHtml(d.amount || '0', 32);
      const symbol = escapeHtml(d.symbol || '', 20);
      const reason = escapeHtml(d.reason || 'Средства возвращены на баланс.', 350);
      return [
        '↩️ <b>Вывод отклонён — средства возвращены на баланс</b>',
        `Заявка: <code>${id}</code> (${amount} ${symbol})`,
        `Причина: ${reason}`,
      ].join('\n');
    }

    case 'balance_adjusted': {
      const delta = Number(d.delta || 0);
      const sign = delta >= 0 ? '+' : '';
      const symbol = escapeHtml(d.symbol || '', 20);
      const nextBal = escapeHtml(d.newBalance ?? '', 32);
      const note = d.note ? escapeHtml(d.note, 300) : '';
      return [
        '💼 <b>Корректировка баланса кабинета</b>',
        `Изменение: <b>${sign}${escapeHtml(delta, 32)} ${symbol}</b>`,
        nextBal !== '' ? `Текущий баланс: <b>${nextBal} ${symbol}</b>` : '',
        note ? `Основание: ${note}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    case 'support_reply': {
      const text = escapeHtml(d.text || '', 600);
      return [
        '💬 <b>Ответ оператора KryptonEX</b>',
        '',
        text ? `«${text}»` : 'Поступило новое сообщение в чате поддержки.',
      ].join('\n');
    }

    default:
      return null;
  }
}

export async function dispatchTelegramNotification(params: {
  body: unknown;
  authHeader?: string | null;
}): Promise<DispatchResult> {
  const { botToken, adminChatId, configured } = getEnvConfig();

  if (!params.body || typeof params.body !== 'object') {
    return {
      status: 400,
      body: { ok: false, configured, error: 'Некорректное тело запроса' },
    };
  }

  const reqBody = params.body as TelegramNotifyRequestBody;
  const type = reqBody.type;
  const data = reqBody.data && typeof reqBody.data === 'object' ? reqBody.data : {};

  if (!type) {
    return {
      status: 400,
      body: { ok: false, configured, error: 'Не указан тип уведомления' },
    };
  }

  const requiresAdmin = type === 'test_admin' || type === 'client_status_update';
  const requiresAuth =
    requiresAdmin ||
    type === 'support_message' ||
    type === 'deposit_submitted' ||
    type === 'withdrawal_created' ||
    type === 'dispute_address';

  let verifiedUser: VerifiedFirebaseUser | null = null;
  if (requiresAuth) {
    verifiedUser = await verifyFirebaseIdToken(params.authHeader);
    if (!verifiedUser) {
      return {
        status: 401,
        body: { ok: false, configured, error: 'Требуется авторизация Firebase' },
      };
    }
    if (requiresAdmin && !verifiedUser.isAdmin) {
      return {
        status: 403,
        body: { ok: false, configured, error: 'Доступ разрешён только администратору' },
      };
    }
  }

  if (!configured) {
    return {
      status: 200,
      body: {
        ok: false,
        configured: false,
        delivered: false,
        reason: 'Переменные TELEGRAM_BOT_TOKEN и TELEGRAM_ADMIN_CHAT_ID не настроены на сервере',
      },
    };
  }

  if (type === 'client_status_update') {
    const rawChatId = String(reqBody.clientChatId || '').trim();
    if (!/^-?\d{5,20}$/.test(rawChatId)) {
      return {
        status: 200,
        body: {
          ok: true,
          configured: true,
          delivered: false,
          reason: 'У клиента не привязан числовой Telegram Chat ID',
        },
      };
    }
    const clientMsg = formatClientNotificationText(data);
    if (!clientMsg) {
      return {
        status: 400,
        body: { ok: false, configured: true, error: 'Неизвестный тип клиентского уведомления' },
      };
    }
    const sent = await sendTelegramBotMessage(botToken, rawChatId, clientMsg);
    return {
      status: 200,
      body: {
        ok: sent.ok,
        configured: true,
        delivered: sent.ok,
        error: sent.error,
      },
    };
  }

  const adminMsg = formatAdminNotificationText(type, data, verifiedUser);
  if (!adminMsg) {
    return {
      status: 400,
      body: { ok: false, configured: true, error: 'Неизвестный тип уведомления' },
    };
  }

  const sent = await sendTelegramBotMessage(botToken, adminChatId, adminMsg);
  return {
    status: 200,
    body: {
      ok: sent.ok,
      configured: true,
      delivered: sent.ok,
      error: sent.error,
    },
  };
}
