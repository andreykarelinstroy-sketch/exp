const SOUND_ENABLED_KEY = 'kryptonex_sound_enabled_v1';

export type SoundKind = 'outgoing' | 'message' | 'funds';

let audioCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function initAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export function isSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_ENABLED_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  volume: number,
  type: OscillatorType = 'sine'
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playSound(kind: SoundKind): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      if (kind === 'outgoing') {
        // Soft ascending confirmation chime (C5 -> G5)
        playTone(ctx, 523.25, 0, 0.14, 0.09, 'sine');
        playTone(ctx, 783.99, 0.08, 0.22, 0.1, 'triangle');
      } else if (kind === 'message') {
        // Clear operator/client message bell (E5 -> B5)
        playTone(ctx, 659.25, 0, 0.18, 0.12, 'sine');
        playTone(ctx, 987.77, 0.11, 0.28, 0.13, 'triangle');
      } else {
        // Bright three-note coin/funds chime (G5 -> B5 -> D6)
        playTone(ctx, 783.99, 0, 0.16, 0.12, 'sine');
        playTone(ctx, 987.77, 0.1, 0.18, 0.12, 'sine');
        playTone(ctx, 1174.66, 0.21, 0.34, 0.14, 'triangle');
      }
    } catch {
      // ignore synthesis errors
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}
