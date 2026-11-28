import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { hasAudioGestureUnlocked, registerAudioUnlockListener, speakSmart, stopSpeaking } from "./TtsService";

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
const ROUTE_TTS_DEBOUNCE_MS = 180;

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
  const pendingGesturePayloadRef = useRef<ScreenIntentionPayload | null>(null);
  const autoVoiceRef = useRef(autoVoiceEnabled);
  autoVoiceRef.current = autoVoiceEnabled;

  const cancelPendingDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const playPayload = useCallback((payload: ScreenIntentionPayload) => {
    stopSpeaking();
    setIsSpeaking(true);
    void speakSmart(payload.spokenText, payload.voiceLocale, navigator.onLine, () => {
      setIsSpeaking(false);
    }).then((res) => {
      if (!res.spoken) {
        setIsSpeaking(false);
      }
    });
  }, []);

  useEffect(() => {
    return registerAudioUnlockListener(() => {
      const deferred = pendingGesturePayloadRef.current;
      if (deferred && autoVoiceRef.current) {
        pendingGesturePayloadRef.current = null;
        const fullKey = `${deferred.route}::${deferred.signature}::${deferred.voiceLocale}`;
        if (lastSpokenSignatureRef.current !== fullKey) {
          lastSpokenSignatureRef.current = fullKey;
          playPayload(deferred);
        }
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
        // Hold initial pre-interaction voice-out safely until the user clicks or taps once
        pendingGesturePayloadRef.current = payload;
        return;
      }

      pendingGesturePayloadRef.current = null;
      cancelPendingDebounce();
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        lastSpokenSignatureRef.current = fullKey;
        playPayload(payload);
      }, ROUTE_TTS_DEBOUNCE_MS);
    },
    [autoVoiceEnabled, cancelPendingDebounce, playPayload]
  );

  const toggleAutoVoice = useCallback(() => {
    cancelPendingDebounce();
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
        playPayload(current);
      }
      return next;
    });
  }, [cancelPendingDebounce, current, playPayload]);

  const replayCurrent = useCallback(() => {
    cancelPendingDebounce();
    pendingGesturePayloadRef.current = null;
    if (current) {
      playPayload(current);
    }
  }, [cancelPendingDebounce, current, playPayload]);

  const clearIntention = useCallback(() => {
    cancelPendingDebounce();
    pendingGesturePayloadRef.current = null;
    stopSpeaking();
    setIsSpeaking(false);
    setCurrent(null);
    lastSpokenSignatureRef.current = "";
  }, [cancelPendingDebounce]);

  useEffect(() => {
    return () => {
      cancelPendingDebounce();
      stopSpeaking();
    };
  }, [cancelPendingDebounce]);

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
    throw new Error("useIntentionGuide must be used inside IntentionProvider");
  }
  return ctx;
}
