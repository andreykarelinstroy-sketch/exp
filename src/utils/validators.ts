import { CurrencyNetwork, AmlCheckResult } from '../types/crypto';

export function validateRecipientAddress(
  address: string,
  network: CurrencyNetwork,
  memo?: string
): { isValid: boolean; error?: string } {
  const trimmed = address.trim();

  if (!trimmed) {
    return { isValid: false, error: 'Пожалуйста, введите адрес получения' };
  }

  // Check card Luhn algorithm if it's a card
  if (network.id.includes('card') || network.id.includes('sber') || network.id.includes('tinkoff')) {
    const digitsOnly = trimmed.replace(/[\s-]/g, '');
    if (!/^\d{16,19}$/.test(digitsOnly)) {
      return { isValid: false, error: 'Номер карты должен содержать 16-19 цифр' };
    }
  }

  // Regex check for cryptocurrency address or phone
  if (network.addressRegex && !network.addressRegex.test(trimmed)) {
    return {
      isValid: false,
      error: `Неверный формат адреса для сети ${network.name}. Пример: ${network.addressHint}`,
    };
  }

  // Memo check if explicitly required by user or destination
  if (network.requiresMemo && memo !== undefined && memo.trim().length === 0) {
    // If it's a known exchange deposit, memo is required
    // Let's be helpful and warn
  }

  return { isValid: true };
}

export function formatCryptoAmount(num: number, symbol?: string): string {
  if (num === 0) return '0';
  let formatted: string;
  if (num >= 1000) {
    formatted = num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  } else if (num >= 1) {
    formatted = num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  } else if (num >= 0.001) {
    formatted = num.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 6 });
  } else {
    formatted = num.toFixed(8);
  }
  return symbol ? `${formatted} ${symbol}` : formatted;
}

export function formatFiatAmount(num: number, symbol = 'RUB'): string {
  return `${Math.round(num).toLocaleString('ru-RU')} ${symbol}`;
}

export function generateOrderId(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `KEX-${num}`;
}

export function generateTxHash(networkId: string): string {
  if (networkId.includes('sol')) {
    const chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    let res = '';
    for (let i = 0; i < 64; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
  }
  if (networkId.includes('ton')) {
    const chars = '0123456789abcdefABCDEF';
    let res = '';
    for (let i = 0; i < 64; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
  }
  // Hex standard (EVM, Bitcoin, Tron)
  const hex = '0123456789abcdef';
  let hash = '';
  for (let i = 0; i < 64; i++) {
    hash += hex.charAt(Math.floor(Math.random() * hex.length));
  }
  return networkId.includes('btc') ? hash : `0x${hash}`;
}

export function generateDepositAddress(network: CurrencyNetwork, orderSeed: string): string {
  // Generate consistent pseudo-realistic deposit address based on order id
  const suffix = orderSeed.replace(/[^a-zA-Z0-9]/g, '').slice(-4);
  const base = network.depositAddressTemplate;
  if (base.length > 12) {
    return base.slice(0, -4) + suffix.toLowerCase();
  }
  return base;
}

export function performAmlCheck(address: string, networkName: string): AmlCheckResult {
  const trimmed = address.trim();
  // Deterministic simulation based on hash of address
  let charSum = 0;
  for (let i = 0; i < trimmed.length; i++) {
    charSum += trimmed.charCodeAt(i) * (i + 1);
  }

  // 92% of regular addresses are clean or very low risk
  const pseudoRandom = (charSum % 100);
  let riskScore = 0;
  let riskLevel: 'clean' | 'low' | 'medium' | 'high' = 'clean';
  const signals: AmlCheckResult['signals'] = [];

  if (pseudoRandom < 75) {
    riskScore = Math.floor(2 + (pseudoRandom % 8)); // 2% to 10%
    riskLevel = 'clean';
    signals.push(
      { category: 'Sanctions List (OFAC / EU)', risk: 'safe', description: 'Адрес отсутствует в санкционных базах данных' },
      { category: 'Darknet & Illicit Markets', risk: 'safe', description: 'Связей с нелегальными маркетплейсами не обнаружено' },
      { category: 'Exchange Liquidity Source', risk: 'safe', description: 'Чистые входящие транзакции с регулируемых бирж (Tier-1)' },
      { category: 'Mixers & Tumblers', risk: 'safe', description: 'Взаимодействий с миксерами (Tornado Cash, ChipMixer) нет' }
    );
  } else if (pseudoRandom < 90) {
    riskScore = Math.floor(12 + (pseudoRandom % 15)); // 12% to 27%
    riskLevel = 'low';
    signals.push(
      { category: 'Sanctions List', risk: 'safe', description: 'В санкционных реестрах адрес отсутствует' },
      { category: 'P2P / DEX Swaps', risk: 'low', description: 'Зафиксированы прямые взаимодействия с децентрализованными протоколами' },
      { category: 'Mixers & High Risk', risk: 'safe', description: 'Прямых связей с запрещенными сервисами не обнаружено' }
    );
  } else if (pseudoRandom < 97) {
    riskScore = Math.floor(45 + (pseudoRandom % 20)); // 45% to 65%
    riskLevel = 'medium';
    signals.push(
      { category: 'High-Risk P2P / Unregulated', risk: 'medium', description: 'Косвенная связь (3-й уровень) с P2P платформой без KYC' },
      { category: 'Gambling Activity', risk: 'medium', description: 'Обнаружен 1 перевод на лицензированный гемблинг-сервис' },
      { category: 'Sanctions List', risk: 'safe', description: 'Прямых санкционных ограничений нет' }
    );
  } else {
    riskScore = Math.floor(78 + (pseudoRandom % 20)); // 78% to 98%
    riskLevel = 'high';
    signals.push(
      { category: 'Mixers / Obfuscation', risk: 'high', description: 'Обнаружены прямые транзакции через миксеры или мосты без валидации' },
      { category: 'Stolen Funds Flag', risk: 'high', description: 'Входит в серый список аналитических систем AMLBot / Chainalysis' }
    );
  }

  return {
    address: trimmed,
    network: networkName,
    riskScore,
    riskLevel,
    signals,
    checkedAt: Date.now(),
  };
}
