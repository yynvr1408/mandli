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

export type SpeechSource = "user" | "auto_intention";

let activeAudio: HTMLAudioElement | null = null;
const clientAudioCache = new Map<string, { base64: string; mime: string; provider: string }>();
let userGestureUnlocked = false;
const unlockCallbacks = new Set<() => void>();
const preemptListeners = new Set<() => void>();

// Monotonic sequence guard so stale async /tts fetches can never play over newer speech.
let speechSeq = 0;
let activeController: AbortController | null = null;
let activeOnEnd: (() => void) | null = null;

export function hasAudioGestureUnlocked(): boolean {
  return userGestureUnlocked;
}

export function subscribeAutoVoicePreempt(cb: () => void): () => void {
  preemptListeners.add(cb);
  return () => {
    preemptListeners.delete(cb);
  };
}

/**
 * Call synchronously when a user clicks a voice button (e.g. "Hear Hisaab")
 * so queued auto-intention voice-outs yield immediately before async fetches start.
 */
export function preemptAutoVoice(): void {
  preemptListeners.forEach((cb) => cb());
  stopSpeaking();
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
let cloudCapsResolved = false;
let cloudCapsInFlight: Promise<void> | null = null;

export function configureCloudTtsCapabilities(caps: {
  elevenlabsTtsAvailable: boolean;
  elevenlabsTeluguAvailable: boolean;
}): void {
  cloudTtsCapabilities = { ...caps };
  cloudCapsResolved = true;
}

async function ensureCloudTtsCapabilities(): Promise<void> {
  if (cloudCapsResolved) return;
  if (!cloudCapsInFlight) {
    cloudCapsInFlight = mandliApi
      .getVoiceCapabilities()
      .then((caps) => {
        configureCloudTtsCapabilities({
          elevenlabsTtsAvailable: Boolean(caps.elevenlabs_tts_available),
          elevenlabsTeluguAvailable: Boolean(caps.elevenlabs_telugu_tts_available),
        });
      })
      .catch(() => {
        // Leave unresolved so next online attempt can retry if backend was waking
      })
      .finally(() => {
        cloudCapsInFlight = null;
      });
  }
  await Promise.race([
    cloudCapsInFlight,
    new Promise<void>((resolve) => {
      setTimeout(resolve, 3500);
    }),
  ]);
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

  const target = locale.replace(/_/g, "-").toLowerCase();
  const exact = voices.find((v) => v.lang.replace(/_/g, "-").toLowerCase() === target);
  if (exact) return exact;

  const prefix = target.split("-")[0];
  const prefixMatch = voices.find((v) =>
    v.lang.replace(/_/g, "-").toLowerCase().startsWith(prefix)
  );
  return prefixMatch || null;
}

function stopActiveMediaOnly(): void {
  if (activeController) {
    try {
      activeController.abort();
    } catch {
      // ignore abort errors
    }
    activeController = null;
  }
  if (activeAudio) {
    try {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.src = "";
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (activeOnEnd) {
    const prevEnd = activeOnEnd;
    activeOnEnd = null;
    prevEnd();
  }
}

function supersededResult(): TtsResult {
  return {
    spoken: false,
    voiceName: null,
    provider: "superseded",
  };
}

function formatTextForSpeech(text: string, locale: string): string {
  const lang = (locale || "en-IN").toLowerCase();
  const isTe = lang.startsWith("te");
  const isHi = lang.startsWith("hi");

  let out = text.replace(
    /(?:₹|rs\.?|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)(?:\s*\/-)?/gi,
    (_m, rawNum: string) => {
      const num = rawNum.replace(/,/g, "");
      if (isTe) return `${num} రూపాయలు`;
      if (isHi) return `${num} रुपये`;
      return `${num} ${num === "1" ? "rupee" : "rupees"}`;
    }
  );

  // Strip Indian/Western formatting commas from standalone numbers (e.g. "9,200" -> "9200")
  out = out.replace(/\b(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)\b/g, (_m, n: string) => n.replace(/,/g, ""));

  const unitMap: Array<[RegExp, [string, string, string]]> = [
    [/(\d+(?:\.\d+)?)\s*(?:kgs?|kilograms?)\b/gi, [" kilograms", " किलो", " కిలోలు"]],
    [/(\d+(?:\.\d+)?)\s*(?:gms?|grams?)\b/gi, [" grams", " ग्राम", " గ్రాములు"]],
    [/(\d+(?:\.\d+)?)\s*(?:ltrs?|litres?|liters?|l)\b/gi, [" litres", " लीटर", " లీటర్లు"]],
    [/(\d+(?:\.\d+)?)\s*ml\b/gi, [" millilitres", " मिलीलीटर", " మిల్లీలీటర్లు"]],
    [/(\d+(?:\.\d+)?)\s*(?:pcs|pieces?)\b/gi, [" pieces", " पीस", " పీసులు"]],
    [/(\d+(?:\.\d+)?)\s*(?:pkts?|packets?)\b/gi, [" packets", " पैकेट", " ప్యాకెట్లు"]],
    [/(\d+(?:\.\d+)?)\s*(?:doz|dozens?)\b/gi, [" dozen", " दर्जन", " డజను"]],
  ];
  const idx = isTe ? 2 : isHi ? 1 : 0;
  for (const [pat, labels] of unitMap) {
    out = out.replace(pat, (_m, qty: string) => `${qty}${labels[idx]}`);
  }

  out = out
    .replace(/\bRs\.?\b/gi, isTe ? "రూపాయలు" : isHi ? "रुपये" : "rupees")
    .replace(/\s*&\s*/g, isTe ? " మరియు " : isHi ? " और " : " and ")
    .replace(/\bUPI\b/g, "U P I")
    .replace(/\s*[·•|]\s*/g, ", ")
    .replace(/\(/g, ", ")
    .replace(/\)/g, "")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return out;
}

export function speakText(
  text: string,
  locale: string,
  onEnd?: () => void,
  expectedSeq?: number
): TtsResult {
  const targetSeq = expectedSeq ?? ++speechSeq;
  if (expectedSeq === undefined) {
    stopActiveMediaOnly();
  }
  if (targetSeq !== speechSeq) {
    onEnd?.();
    return supersededResult();
  }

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
    stopActiveMediaOnly();
    const spokenContent = formatTextForSpeech(text, locale);
    const utter = new SpeechSynthesisUtterance(spokenContent);
    utter.lang = locale;
    if (matchedVoice) {
      utter.voice = matchedVoice;
    }
    utter.rate = 0.98;
    activeOnEnd = onEnd || null;
    const finish = () => {
      if (activeOnEnd === (onEnd || null)) {
        activeOnEnd = null;
      }
      onEnd?.();
    };
    utter.onend = finish;
    utter.onerror = finish;
    window.speechSynthesis.speak(utter);
    return {
      spoken: true,
      voiceName: matchedVoice?.name || "System Default",
      provider: "browser_speech_synthesis",
    };
  } catch {
    activeOnEnd = null;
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
  mySeq: number,
  onEnd?: () => void
): Promise<TtsResult> {
  if (mySeq !== speechSeq) {
    onEnd?.();
    return supersededResult();
  }
  stopActiveMediaOnly();
  const audio = new Audio(`data:${mime};base64,${base64}`);
  activeAudio = audio;
  activeOnEnd = onEnd || null;
  const finish = () => {
    if (activeAudio === audio) activeAudio = null;
    if (activeOnEnd === (onEnd || null)) activeOnEnd = null;
    onEnd?.();
  };
  audio.onended = finish;
  audio.onerror = finish;
  await audio.play();
  if (mySeq !== speechSeq) {
    stopActiveMediaOnly();
    return supersededResult();
  }
  return {
    spoken: true,
    voiceName: provider,
    provider,
    audioBase64: base64,
  };
}

/**
 * Single-speaker Smart TTS:
 * 1. Preempts queued auto-intention voices whenever a manual button speaks.
 * 2. Aborts & discards stale in-flight ElevenLabs responses so two voices never overlap.
 * 3. Plays cached clip in <1ms; awaits capabilities lazily if startup check hasn't settled yet.
 */
export async function speakSmart(
  text: string,
  locale: string,
  isOnline: boolean,
  onEnd?: () => void,
  options?: { source?: SpeechSource }
): Promise<TtsResult> {
  const source = options?.source ?? "user";
  if (source !== "auto_intention") {
    preemptListeners.forEach((cb) => cb());
  }

  const mySeq = ++speechSeq;
  stopActiveMediaOnly();

  const cacheKey = `${locale}::${text}`;
  const cached = clientAudioCache.get(cacheKey);
  if (cached) {
    try {
      return await playCachedBase64Audio(
        cached.base64,
        cached.mime,
        cached.provider,
        mySeq,
        onEnd
      );
    } catch {
      if (mySeq !== speechSeq) return supersededResult();
    }
  }

  if (isOnline && !cloudCapsResolved) {
    await ensureCloudTtsCapabilities();
    if (mySeq !== speechSeq) {
      onEnd?.();
      return supersededResult();
    }
  }

  const isTelugu = locale.toLowerCase().startsWith("te");
  const canTryCloud =
    isOnline &&
    (!cloudCapsResolved ||
      (cloudTtsCapabilities.elevenlabsTtsAvailable &&
        (!isTelugu || cloudTtsCapabilities.elevenlabsTeluguAvailable)));

  if (canTryCloud) {
    const controller = new AbortController();
    activeController = controller;
    try {
      const normalizedSpeech = formatTextForSpeech(text, locale);
      const cloudRes = await mandliApi.synthesizeSpeech(normalizedSpeech, locale, controller.signal);
      if (activeController === controller) activeController = null;
      if (mySeq !== speechSeq) {
        onEnd?.();
        return supersededResult();
      }
      if (cloudRes.available && cloudRes.audio_base64) {
        const mime = cloudRes.mime_type || "audio/mpeg";
        clientAudioCache.set(cacheKey, {
          base64: cloudRes.audio_base64,
          mime,
          provider: cloudRes.provider,
        });
        return await playCachedBase64Audio(
          cloudRes.audio_base64,
          mime,
          cloudRes.provider,
          mySeq,
          onEnd
        );
      }
    } catch {
      if (activeController === controller) activeController = null;
      if (mySeq !== speechSeq) {
        onEnd?.();
        return supersededResult();
      }
      // Fall back instantaneously to browser TTS
    }
  }

  if (mySeq !== speechSeq) {
    onEnd?.();
    return supersededResult();
  }
  return speakText(text, locale, onEnd, mySeq);
}

export function stopSpeaking(): void {
  speechSeq += 1;
  stopActiveMediaOnly();
}
