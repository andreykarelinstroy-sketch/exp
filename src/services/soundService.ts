const SOUND_ENABLED_KEY = 'kryptonex_sound_enabled_v1';

export type SoundKind = 'outgoing' | 'message' | 'funds';

let audioCtx: AudioContext | null = null;
let unlockBound = false;
let audioUnlocked = false;
const unlockListeners = new Set<(unlocked: boolean) => void>();

const wavUrlCache: Partial<Record<SoundKind, string>> = {};
let audioElPool: HTMLAudioElement | null = null;

function notifyUnlockListeners() {
  unlockListeners.forEach((cb) => {
    try {
      cb(audioUnlocked);
    } catch {
      // ignore listener errors
    }
  });
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
      audioCtx.onstatechange = () => {
        if (audioCtx?.state === 'running' && !audioUnlocked) {
          audioUnlocked = true;
          notifyUnlockListeners();
        }
      };
    } catch {
      return null;
    }
  }
  return audioCtx;
}

interface ToneSpec {
  freq: number;
  startSec: number;
  durationSec: number;
  gain: number;
}

const SOUND_SPECS: Record<SoundKind, ToneSpec[]> = {
  outgoing: [
    { freq: 587.33, startSec: 0, durationSec: 0.14, gain: 0.42 }, // D5
    { freq: 880.0, startSec: 0.09, durationSec: 0.24, gain: 0.45 }, // A5
  ],
  message: [
    { freq: 783.99, startSec: 0, durationSec: 0.16, gain: 0.55 }, // G5
    { freq: 1174.66, startSec: 0.11, durationSec: 0.26, gain: 0.58 }, // D6
    { freq: 1567.98, startSec: 0.23, durationSec: 0.34, gain: 0.48 }, // G6
  ],
  funds: [
    { freq: 880.0, startSec: 0, durationSec: 0.15, gain: 0.55 }, // A5
    { freq: 1108.73, startSec: 0.09, durationSec: 0.17, gain: 0.56 }, // C#6
    { freq: 1318.51, startSec: 0.19, durationSec: 0.2, gain: 0.58 }, // E6
    { freq: 1760.0, startSec: 0.3, durationSec: 0.38, gain: 0.52 }, // A6
  ],
};

function buildWavUrl(kind: SoundKind): string | null {
  if (typeof window === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null;
  }
  const cached = wavUrlCache[kind];
  if (cached) return cached;

  const specs = SOUND_SPECS[kind];
  const sampleRate = 22050;
  const totalSec =
    Math.max(...specs.map((s) => s.startSec + s.durationSec)) + 0.05;
  const numSamples = Math.ceil(totalSec * sampleRate);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    let sample = 0;

    for (const tone of specs) {
      const localT = t - tone.startSec;
      if (localT >= 0 && localT <= tone.durationSec) {
        const attack = Math.min(1, localT / 0.012);
        const decay = Math.pow(1 - localT / tone.durationSec, 1.8);
        const env = attack * decay;
        const fundamental = Math.sin(2 * Math.PI * tone.freq * localT);
        const overtone = 0.35 * Math.sin(2 * Math.PI * tone.freq * 2 * localT);
        sample += tone.gain * env * (fundamental + overtone);
      }
    }

    const clamped = Math.max(-0.95, Math.min(0.95, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  wavUrlCache[kind] = url;
  return url;
}

export function isAudioUnlocked(): boolean {
  if (audioCtx && audioCtx.state === 'running') {
    return true;
  }
  return audioUnlocked;
}

export function subscribeAudioUnlock(cb: (unlocked: boolean) => void): () => void {
  unlockListeners.add(cb);
  cb(isAudioUnlocked());
  return () => {
    unlockListeners.delete(cb);
  };
}

export async function unlockAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  let ok = false;

  if (ctx) {
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }
    if (ctx.state === 'running') {
      ok = true;
    }
  }

  // Also pre-warm shared HTMLAudioElement synchronously inside gesture
  if (typeof Audio !== 'undefined') {
    try {
      if (!audioElPool) {
        audioElPool = new Audio();
      }
      const silentUrl = buildWavUrl('outgoing');
      if (silentUrl && !audioUnlocked) {
        audioElPool.src = silentUrl;
        audioElPool.volume = 0.001;
        await audioElPool.play().catch(() => {});
        audioElPool.pause();
        audioElPool.currentTime = 0;
        audioElPool.volume = 1;
        ok = true;
      }
    } catch {
      // ignore
    }
  }

  if (ok && !audioUnlocked) {
    audioUnlocked = true;
    notifyUnlockListeners();
  }
  return isAudioUnlocked();
}

export function initAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;

  const unlock = () => {
    void unlockAudio();
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('click', unlock, { passive: true });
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

function playWebAudioSpec(ctx: AudioContext, specs: ToneSpec[]): void {
  const baseTime = ctx.currentTime;
  for (const tone of specs) {
    const start = baseTime + tone.startSec;
    const osc = ctx.createOscillator();
    const harmonicOsc = ctx.createOscillator();
    const gain = ctx.createGain();
    const harmGain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(tone.freq, start);

    harmonicOsc.type = 'sine';
    harmonicOsc.frequency.setValueAtTime(tone.freq * 2, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(tone.gain, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.durationSec);

    harmGain.gain.setValueAtTime(0.0001, start);
    harmGain.gain.linearRampToValueAtTime(tone.gain * 0.35, start + 0.012);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, start + tone.durationSec * 0.85);

    osc.connect(gain);
    harmonicOsc.connect(harmGain);
    gain.connect(ctx.destination);
    harmGain.connect(ctx.destination);

    osc.start(start);
    harmonicOsc.start(start);
    osc.stop(start + tone.durationSec + 0.03);
    harmonicOsc.stop(start + tone.durationSec + 0.03);
  }
}

function playHtmlWavFallback(kind: SoundKind): void {
  if (typeof Audio === 'undefined') return;
  const url = buildWavUrl(kind);
  if (!url) return;
  try {
    const el = new Audio(url);
    el.volume = 0.9;
    void el.play().catch(() => {});
  } catch {
    // ignore
  }
}

export function playSound(kind: SoundKind): void {
  if (!isSoundEnabled()) return;

  const ctx = getAudioContext();
  if (ctx && ctx.state === 'running') {
    try {
      playWebAudioSpec(ctx, SOUND_SPECS[kind]);
      return;
    } catch {
      // fall back to HTMLAudio WAV
    }
  }

  if (ctx && ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          audioUnlocked = true;
          notifyUnlockListeners();
          playWebAudioSpec(ctx, SOUND_SPECS[kind]);
        } else {
          playHtmlWavFallback(kind);
        }
      })
      .catch(() => {
        playHtmlWavFallback(kind);
      });
    return;
  }

  playHtmlWavFallback(kind);
}
