let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

/** Safely initialize and resume the Web Audio context after a user interaction gesture. */
export function unlockAudioContext(): void {
  try {
    getAudioContext();
  } catch {
    // ignore restricted Web Audio environments
  }
}

function playTone(freq: number, startOffsetSec: number, durationSec: number, volume = 0.14): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Bright cash-register chime when a financial operation commits. */
export function playSuccessChime(): void {
  try {
    playTone(523.25, 0.0, 0.12); // C5
    playTone(659.25, 0.09, 0.14); // E5
    playTone(783.99, 0.18, 0.25); // G5
  } catch {
    // ignore Web Audio block
  }
}

/** Soft attention chime when microphone opens or asks a question. */
export function playPromptBeep(): void {
  try {
    playTone(587.33, 0.0, 0.1, 0.1); // D5
    playTone(740.0, 0.1, 0.12, 0.1);
  } catch {
    // ignore
  }
}

/** Gentle descending tone when an operation is cancelled. */
export function playCancelTone(): void {
  try {
    playTone(392.0, 0.0, 0.12, 0.1);
    playTone(293.66, 0.11, 0.18, 0.1);
  } catch {
    // ignore
  }
}
