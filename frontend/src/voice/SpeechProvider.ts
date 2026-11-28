export type VoiceProviderState = "idle" | "listening" | "unavailable" | "error";

export interface SpeechCallbacks {
  onInterim?: (text: string) => void;
  onFinal: (text: string, confidence: number | null) => void;
  onError: (message: string) => void;
  onStateChange?: (state: VoiceProviderState) => void;
}

/**
 * Provider-independent SpeechRecognitionProvider interface.
 * Future on-device providers (whisper.cpp, Vosk, sherpa-onnx) implement this exact contract.
 */
export interface SpeechRecognitionProvider {
  readonly name: string;
  isSupported(): boolean;
  isOnline(): boolean;
  supportedLanguages(): string[];
  start(language: string, callbacks: SpeechCallbacks): void;
  stop(): void;
  cancel(): void;
  getStatus(): VoiceProviderState;
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: any) => void) | null;
  onerror: ((ev: any) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function getWebSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, SpeechRecognitionCtor | undefined>;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export class WebSpeechProvider implements SpeechRecognitionProvider {
  readonly name = "Browser Web Speech API";
  private recognition: InstanceType<SpeechRecognitionCtor> | null = null;
  private status: VoiceProviderState = "idle";

  isSupported(): boolean {
    return getWebSpeechCtor() !== null;
  }

  isOnline(): boolean {
    return typeof navigator !== "undefined" ? navigator.onLine : true;
  }

  supportedLanguages(): string[] {
    return ["en-IN", "hi-IN", "te-IN"];
  }

  getStatus(): VoiceProviderState {
    if (!this.isSupported()) return "unavailable";
    return this.status;
  }

  start(language: string, callbacks: SpeechCallbacks): void {
    const Ctor = getWebSpeechCtor();
    if (!Ctor) {
      this.status = "unavailable";
      callbacks.onStateChange?.("unavailable");
      callbacks.onError(
        "Browser speech recognition is unavailable here. Use Chrome/Edge or enter via text / Wispr Flow dictation."
      );
      return;
    }
    if (!this.isOnline()) {
      this.status = "unavailable";
      callbacks.onStateChange?.("unavailable");
      callbacks.onError(
        "Offline speech recognition is not available on this device. Use manual text entry or installed offline dictation."
      );
      return;
    }

    this.cancel();
    const rec = new Ctor();
    rec.lang = language;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    let deliveredFinal = false;

    rec.onstart = () => {
      this.status = "listening";
      callbacks.onStateChange?.("listening");
    };

    rec.onresult = (event: any) => {
      let interim = "";
      let finalTranscript = "";
      let realConfidence: number | null = null;

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const alt = result[0];
        if (result.isFinal) {
          finalTranscript += alt.transcript;
          // Only attach confidence if browser actually provided a finite positive value
          if (typeof alt.confidence === "number" && alt.confidence > 0 && alt.confidence <= 1) {
            realConfidence = Number(alt.confidence.toFixed(2));
          }
        } else {
          interim += alt.transcript;
        }
      }

      if (interim && callbacks.onInterim) {
        callbacks.onInterim(interim.trim());
      }
      if (finalTranscript.trim()) {
        deliveredFinal = true;
        this.status = "idle";
        callbacks.onStateChange?.("idle");
        callbacks.onFinal(finalTranscript.trim(), realConfidence);
      }
    };

    rec.onerror = (event: any) => {
      this.status = "error";
      callbacks.onStateChange?.("error");
      const errCode = event?.error || "unknown";
      const humanMap: Record<string, string> = {
        "not-allowed": "Microphone permission denied. Please allow mic access or use text / Wispr Flow input.",
        "no-speech": "No speech detected. Tap the mic and speak clearly, or type below.",
        network: "Online speech recognition could not reach speech service. Use manual text or offline entry.",
        "audio-capture": "No microphone detected on this device. Use manual text or sample commands below.",
      };
      callbacks.onError(humanMap[errCode] || `Speech recognition error (${errCode}). Use text fallback below.`);
    };

    rec.onend = () => {
      if (this.status === "listening" && !deliveredFinal) {
        this.status = "idle";
        callbacks.onStateChange?.("idle");
      }
      this.recognition = null;
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.status = "error";
      callbacks.onStateChange?.("error");
      callbacks.onError("Could not start microphone capture. Please try again or use text input.");
    }
  }

  stop(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
    this.status = "idle";
  }

  cancel(): void {
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    this.status = "idle";
  }
}

/**
 * Placeholder interface for future on-device offline speech engines (whisper.cpp / Vosk / sherpa-onnx).
 * Honestly reports unavailable in the web prototype rather than faking offline STT.
 */
export class OnDeviceOfflineSpeechStub implements SpeechRecognitionProvider {
  readonly name = "On-Device Offline STT (Planned Interface)";
  isSupported(): boolean {
    return false;
  }
  isOnline(): boolean {
    return false;
  }
  supportedLanguages(): string[] {
    return [];
  }
  start(_language: string, callbacks: SpeechCallbacks): void {
    callbacks.onStateChange?.("unavailable");
    callbacks.onError(
      "Offline speech recognition is not available on this device. You can still enter your instruction manually or use an installed offline dictation service."
    );
  }
  stop(): void {}
  cancel(): void {}
  getStatus(): VoiceProviderState {
    return "unavailable";
  }
}
