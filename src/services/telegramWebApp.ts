export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

interface TelegramBackButton {
  isVisible: boolean;
  show: () => void;
  hide: () => void;
  onClick: (callback: () => void) => void;
  offClick: (callback: () => void) => void;
}

interface TelegramHapticFeedback {
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
  notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  selectionChanged: () => void;
}

interface TelegramWebAppInstance {
  initData: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
    start_param?: string;
  };
  platform?: string;
  version?: string;
  colorScheme?: 'light' | 'dark';
  viewportHeight?: number;
  viewportStableHeight?: number;
  isExpanded?: boolean;
  BackButton?: TelegramBackButton;
  HapticFeedback?: TelegramHapticFeedback;
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  offEvent?: (eventType: string, callback: () => void) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export interface TelegramContextInfo {
  isTelegram: boolean;
  tgUser: TelegramWebAppUser | null;
  platform: string;
}

let activeBackCallback: (() => void) | null = null;

function getTelegramInstance(): TelegramWebAppInstance | null {
  if (typeof window === 'undefined') return null;
  const tg = window.Telegram?.WebApp;
  if (!tg) return null;
  const hasRealTgContext =
    Boolean(tg.initData && tg.initData.length > 0) ||
    Boolean(tg.initDataUnsafe?.user) ||
    Boolean(tg.platform && tg.platform !== 'unknown');
  return hasRealTgContext ? tg : null;
}

export function initTelegramWebApp(): TelegramContextInfo {
  const tg = getTelegramInstance();
  if (!tg) {
    return {
      isTelegram: false,
      tgUser: null,
      platform: 'web',
    };
  }

  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#06080C');
    tg.setBackgroundColor?.('#05070A');
  } catch {
    // Ignore unsupported Telegram WebApp methods in older clients
  }

  document.documentElement.classList.add('tg-webapp');

  const syncViewportHeight = () => {
    const height = tg.viewportStableHeight || tg.viewportHeight || window.innerHeight;
    if (height > 0) {
      document.documentElement.style.setProperty('--tg-viewport-stable-height', `${height}px`);
    }
  };

  syncViewportHeight();
  try {
    tg.onEvent?.('viewportChanged', syncViewportHeight);
  } catch {
    // Ignore
  }

  return {
    isTelegram: true,
    tgUser: tg.initDataUnsafe?.user || null,
    platform: tg.platform || 'telegram',
  };
}

export function hapticFeedback(
  kind: 'light' | 'medium' | 'success' | 'error' | 'selection' = 'light'
): void {
  const tg = getTelegramInstance();
  if (!tg?.HapticFeedback) return;

  try {
    if (kind === 'success' || kind === 'error') {
      tg.HapticFeedback.notificationOccurred(kind);
    } else if (kind === 'selection') {
      tg.HapticFeedback.selectionChanged();
    } else {
      tg.HapticFeedback.impactOccurred(kind);
    }
  } catch {
    // Ignore unsupported haptic feedback
  }
}

export function syncTelegramBackButton(show: boolean, onBack: () => void): void {
  const tg = getTelegramInstance();
  if (!tg?.BackButton) return;

  try {
    if (activeBackCallback) {
      tg.BackButton.offClick(activeBackCallback);
      activeBackCallback = null;
    }

    if (show) {
      activeBackCallback = onBack;
      tg.BackButton.onClick(onBack);
      tg.BackButton.show();
    } else {
      tg.BackButton.hide();
    }
  } catch {
    // Ignore older Telegram clients without BackButton
  }
}
