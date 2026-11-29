import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  hasAudioGestureUnlocked,
  registerAudioUnlockListener,
  speakSmart,
  stopSpeaking,
  subscribeAutoVoicePreempt,
} from "./TtsService";

export interface ScreenIntentionPayload {
  route: string;
  /** Unique fingerprint of the live data + language so we don't repeat unchanged audio on re-render */
  signature: string;
  /** Short visible hint in the user's selected UI language */
  intentionLabel: string;
  /** Visible summary sentence shown in the UI Guide bar (in user's selected UI language) */
  displayText?: string;
  /** Live vernacular detail read aloud in active voice language (TE / HI / EN) */
  spokenText: string;
  voiceLocale: string;
}

interface IntentionContextValue {
  current: ScreenIntentionPayload | null;
  autoVoiceEnabled: boolean;
  isSpeaking: boolean;
  toggleAutoVoice: () => void;
  replayCurrent: () => void;
  publishIntention: (payload: ScreenIntentionPayload) => void;
  clearIntention: () => void;
}

const STORAGE_KEY = "mandli_auto_voice_guide";
const ROUTE_TTS_DEBOUNCE_MS = 220;
const FIRST_GESTURE_GRACE_MS = 90;

const IntentionContext = createContext<IntentionContextValue | null>(null);

export const IntentionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [current, setCurrent] = useState<ScreenIntentionPayload | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoVoiceEnabled, setAutoVoiceEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });

  const lastSpokenSignatureRef = useRef<string>("");
  const debounceTimerRef = useRef<number | null>(null);
  const gestureGraceTimerRef = useRef<number | null>(null);
  const pendingGesturePayloadRef = useRef<ScreenIntentionPayload | null>(null);
  const autoVoiceRef = useRef(autoVoiceEnabled);
  autoVoiceRef.current = autoVoiceEnabled;

  const cancelPendingTimers = useCallback(() => {
    if (typeof window === "undefined") return;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (gestureGraceTimerRef.current !== null) {
      window.clearTimeout(gestureGraceTimerRef.current);
      gestureGraceTimerRef.current = null;
    }
  }, []);

  const playPayload = useCallback(
    (payload: ScreenIntentionPayload, source: "auto_intention" | "user" = "auto_intention") => {
      stopSpeaking();
      setIsSpeaking(true);
      void speakSmart(
        payload.spokenText,
        payload.voiceLocale,
        navigator.onLine,
        () => {
          setIsSpeaking(false);
        },
        { source }
      ).then((res) => {
        if (!res.spoken) {
          setIsSpeaking(false);
        }
      });
    },
    []
  );

  // If the user explicitly clicks any voice button (e.g. "Hear Hisaab"), immediately
  // cancel queued auto-voice so two voices never play back-to-back or overlap.
  useEffect(() => {
    return subscribeAutoVoicePreempt(() => {
      cancelPendingTimers();
      pendingGesturePayloadRef.current = null;
      setIsSpeaking(false);
    });
  }, [cancelPendingTimers]);

  useEffect(() => {
    return registerAudioUnlockListener(() => {
      const deferred = pendingGesturePayloadRef.current;
      if (deferred && autoVoiceRef.current && typeof window !== "undefined") {
        // Delay slightly so if the unlocking click itself was a manual speech button
        // ("Hear Hisaab", mic, etc.), its onClick preempts auto-intention cleanly.
        gestureGraceTimerRef.current = window.setTimeout(() => {
          gestureGraceTimerRef.current = null;
          const payloadToSpeak = pendingGesturePayloadRef.current;
          pendingGesturePayloadRef.current = null;
          if (!payloadToSpeak || !autoVoiceRef.current) return;
          const fullKey = `${payloadToSpeak.route}::${payloadToSpeak.signature}::${payloadToSpeak.voiceLocale}`;
          if (lastSpokenSignatureRef.current !== fullKey) {
            lastSpokenSignatureRef.current = fullKey;
            playPayload(payloadToSpeak, "auto_intention");
          }
        }, FIRST_GESTURE_GRACE_MS);
      }
    });
  }, [playPayload]);

  const publishIntention = useCallback(
    (payload: ScreenIntentionPayload) => {
      setCurrent(payload);
      const fullKey = `${payload.route}::${payload.signature}::${payload.voiceLocale}`;
      if (!autoVoiceEnabled || lastSpokenSignatureRef.current === fullKey) {
        return;
      }

      if (!hasAudioGestureUnlocked()) {
        pendingGesturePayloadRef.current = payload;
        return;
      }

      pendingGesturePayloadRef.current = null;
      cancelPendingTimers();
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        lastSpokenSignatureRef.current = fullKey;
        playPayload(payload, "auto_intention");
      }, ROUTE_TTS_DEBOUNCE_MS);
    },
    [autoVoiceEnabled, cancelPendingTimers, playPayload]
  );

  const toggleAutoVoice = useCallback(() => {
    cancelPendingTimers();
    setAutoVoiceEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // ignore storage restrictions
      }
      if (!next) {
        pendingGesturePayloadRef.current = null;
        stopSpeaking();
        setIsSpeaking(false);
      } else if (current) {
        playPayload(current, "user");
      }
      return next;
    });
  }, [cancelPendingTimers, current, playPayload]);

  const replayCurrent = useCallback(() => {
    cancelPendingTimers();
    pendingGesturePayloadRef.current = null;
    if (current) {
      playPayload(current, "user");
    }
  }, [cancelPendingTimers, current, playPayload]);

  const clearIntention = useCallback(() => {
    cancelPendingTimers();
    pendingGesturePayloadRef.current = null;
    stopSpeaking();
    setIsSpeaking(false);
    setCurrent(null);
    lastSpokenSignatureRef.current = "";
  }, [cancelPendingTimers]);

  useEffect(() => {
    return () => {
      cancelPendingTimers();
      stopSpeaking();
    };
  }, [cancelPendingTimers]);

  return (
    <IntentionContext.Provider
      value={{
        current,
        autoVoiceEnabled,
        isSpeaking,
        toggleAutoVoice,
        replayCurrent,
        publishIntention,
        clearIntention,
      }}
    >
      {children}
    </IntentionContext.Provider>
  );
};

export function useIntentionGuide(): IntentionContextValue {
  const ctx = useContext(IntentionContext);
  if (!ctx) {
    throw new Error("useIntentionGuide must be used within IntentionProvider");
  }
  return ctx;
}
