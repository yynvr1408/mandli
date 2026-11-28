import { mandliApi } from "../api/client";
import { unlockAudioContext } from "./Earcons";

export interface TtsResult {
  spoken: boolean;
  voiceName: string | null;
  provider?: string;
  audioBase64?: string | null;
  reason?: string;
  blockedByAutoplay?: boolean;
}

let activeAudio: HTMLAudioElement | null = null;
const clientAudioCache = new Map<string, { base64: string; mime: string; provider: string }>();
let userGestureUnlocked = false;
const unlockCallbacks = new Set<() => void>();

export function hasAudioGestureUnlocked(): boolean {
  return userGestureUnlocked;
}

export function registerAudioUnlockListener(cb: () => void): () => void {
  if (userGestureUnlocked) {
    cb();
    return () => {};
  }
  unlockCallbacks.add(cb);
  if (typeof window !== "undefined" && unlockCallbacks.size === 1) {
    const onFirstGesture = () => {
      userGestureUnlocked = true;
      unlockAudioContext();
      warmUpBrowserVoices();
      const pending = Array.from(unlockCallbacks);
      unlockCallbacks.clear();
      pending.forEach((fn) => fn());
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
    };
    window.addEventListener("pointerdown", onFirstGesture, { passive: true });
    window.addEventListener("keydown", onFirstGesture, { passive: true });
  }
  return () => {
    unlockCallbacks.delete(cb);
  };
}

let cloudTtsCapabilities = {
  elevenlabsTtsAvailable: false,
  elevenlabsTeluguAvailable: false,
};

export function configureCloudTtsCapabilities(caps: {
  elevenlabsTtsAvailable: boolean;
  elevenlabsTeluguAvailable: boolean;
}): void {
  cloudTtsCapabilities = { ...caps };
}

export function warmUpBrowserVoices(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.getVoices();
    if ("onvoiceschanged" in window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }
  }
}

export function detectBestVoice(locale: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exact = voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase());
  if (exact) return exact;

  const prefix = locale.split("-")[0].toLowerCase();
  const prefixMatch = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
  return prefixMatch || null;
}

export function speakText(text: string, locale: string, onEnd?: () => void): TtsResult {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnd?.();
    return {
      spoken: false,
      voiceName: null,
      provider: "text_only",
      reason: "Browser voice playback unavailable; showing text response.",
    };
  }

  const matchedVoice = detectBestVoice(locale);
  if (!locale.startsWith("en") && !matchedVoice) {
    onEnd?.();
    return {
      spoken: false,
      voiceName: null,
      provider: "text_only",
      reason: `No ${locale} speech voice installed on this browser; displaying text response.`,
    };
  }

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = locale;
    if (matchedVoice) {
      utter.voice = matchedVoice;
    }
    // Brisk, clear pacing suited for fast-moving shop counters
    utter.rate = 1.08;
    if (onEnd) {
      utter.onend = () => onEnd();
      utter.onerror = () => onEnd();
    }
    window.speechSynthesis.speak(utter);
    return {
      spoken: true,
      voiceName: matchedVoice?.name || "System Default",
      provider: "browser_speech_synthesis",
    };
  } catch {
    onEnd?.();
    return {
      spoken: false,
      voiceName: null,
      provider: "text_only",
      reason: "Could not play audio output; displaying text response.",
    };
  }
}

async function playCachedBase64Audio(
  base64: string,
  mime: string,
  provider: string,
  onEnd?: () => void
): Promise<TtsResult> {
  const audio = new Audio(`data:${mime};base64,${base64}`);
  activeAudio = audio;
  audio.onended = () => {
    activeAudio = null;
    onEnd?.();
  };
  audio.onerror = () => {
    activeAudio = null;
    onEnd?.();
  };
  await audio.play();
  return {
    spoken: true,
    voiceName: provider,
    provider,
    audioBase64: base64,
  };
}

/**
 * Ultra-fast Smart TTS:
 * 1. Plays cached audio clip in <1ms if already synthesized.
 * 2. Skips network round-trip in 0ms if ElevenLabs isn't configured for the requested locale.
 * 3. Uses ElevenLabs Flash v2.5 low-latency streaming endpoint when configured.
 */
export async function speakSmart(
  text: string,
  locale: string,
  isOnline: boolean,
  onEnd?: () => void
): Promise<TtsResult> {
  stopSpeaking();
  const cacheKey = `${locale}::${text}`;

  const cached = clientAudioCache.get(cacheKey);
  if (cached) {
    try {
      return await playCachedBase64Audio(cached.base64, cached.mime, cached.provider, onEnd);
    } catch {
      // fall through
    }
  }

  const isTelugu = locale.toLowerCase().startsWith("te");
  const canTryCloud =
    isOnline &&
    cloudTtsCapabilities.elevenlabsTtsAvailable &&
    (!isTelugu || cloudTtsCapabilities.elevenlabsTeluguAvailable);

  if (canTryCloud) {
    try {
      const cloudRes = await mandliApi.synthesizeSpeech(text, locale);
      if (cloudRes.available && cloudRes.audio_base64) {
        const mime = cloudRes.mime_type || "audio/mpeg";
        clientAudioCache.set(cacheKey, {
          base64: cloudRes.audio_base64,
          mime,
          provider: cloudRes.provider,
        });
        return await playCachedBase64Audio(cloudRes.audio_base64, mime, cloudRes.provider, onEnd);
      }
    } catch {
      // Fall back instantaneously to browser TTS
    }
  }
  return speakText(text, locale, onEnd);
}

export function stopSpeaking(): void {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio = null;
    } catch {
      // ignore
    }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
