import { mandliApi } from "../api/client";

export interface TtsResult {
  spoken: boolean;
  voiceName: string | null;
  provider?: string;
  audioBase64?: string | null;
  reason?: string;
}

let activeAudio: HTMLAudioElement | null = null;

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
      reason: "Browser text-to-speech is unavailable; showing text response.",
    };
  }

  const matchedVoice = detectBestVoice(locale);
  if (!locale.startsWith("en") && !matchedVoice) {
    onEnd?.();
    return {
      spoken: false,
      voiceName: null,
      provider: "text_only",
      reason: `No ${locale} speech voice installed on this device/browser; displaying text response.`,
    };
  }

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = locale;
    if (matchedVoice) {
      utter.voice = matchedVoice;
    }
    utter.rate = 0.98;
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

/**
 * Smart TTS: tries optional ElevenLabs backend gateway when available,
 * and falls back seamlessly to browser speechSynthesis / text display.
 */
export async function speakSmart(
  text: string,
  locale: string,
  isOnline: boolean,
  onEnd?: () => void
): Promise<TtsResult> {
  stopSpeaking();
  if (isOnline) {
    try {
      const cloudRes = await mandliApi.synthesizeSpeech(text, locale);
      if (cloudRes.available && cloudRes.audio_base64) {
        const audio = new Audio(`data:${cloudRes.mime_type || "audio/mpeg"};base64,${cloudRes.audio_base64}`);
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
          voiceName: cloudRes.provider,
          provider: cloudRes.provider,
          audioBase64: cloudRes.audio_base64,
        };
      }
    } catch {
      // Fallback transparently to browser TTS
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
