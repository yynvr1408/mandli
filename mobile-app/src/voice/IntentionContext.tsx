import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { speakSmart, stopSpeaking } from "./TtsService";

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

  const publishIntention = useCallback(
    (payload: ScreenIntentionPayload) => {
      setCurrent(payload);
      const fullKey = `${payload.route}::${payload.signature}::${payload.voiceLocale}`;
      if (autoVoiceEnabled && lastSpokenSignatureRef.current !== fullKey) {
        lastSpokenSignatureRef.current = fullKey;
        playPayload(payload);
      }
    },
    [autoVoiceEnabled, playPayload]
  );

  const toggleAutoVoice = useCallback(() => {
    setAutoVoiceEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // ignore storage restrictions
      }
      if (!next) {
        stopSpeaking();
        setIsSpeaking(false);
      } else if (current) {
        playPayload(current);
      }
      return next;
    });
  }, [current, playPayload]);

  const replayCurrent = useCallback(() => {
    if (current) {
      playPayload(current);
    }
  }, [current, playPayload]);

  const clearIntention = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
    setCurrent(null);
    lastSpokenSignatureRef.current = "";
  }, []);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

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
