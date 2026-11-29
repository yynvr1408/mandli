export type VoiceProviderState = "idle" | "listening" | "unavailable" | "error";

export interface SpeechCallbacks {
  onInterim?: (text: string) => void;
  onFinal: (text: string, confidence: number | null) => void;
  onNoSpeech?: () => void;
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
        "Voice mic is unavailable in this browser. Type below or use your keyboard microphone."
      );
      return;
    }
    if (!this.isOnline()) {
      this.status = "unavailable";
      callbacks.onStateChange?.("unavailable");
      callbacks.onError(
        "You are offline — please type your entry below to save it on this device."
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
      const errCode = event?.error || "unknown";
      if (errCode === "no-speech" && callbacks.onNoSpeech) {
        this.status = "idle";
        callbacks.onStateChange?.("idle");
        callbacks.onNoSpeech();
        return;
      }
      this.status = "error";
      callbacks.onStateChange?.("error");
      const humanMap: Record<string, string> = {
        "not-allowed": "Microphone permission denied. Allow mic access or type below.",
        "no-speech": "No speech heard. Tap Speak and talk clearly, or type below.",
        network: "Could not reach voice service. Type below or try again.",
        "audio-capture": "No microphone found. Type below or tap a quick command.",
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
      "Voice recording requires an internet connection on web. Please type your entry below."
    );
  }
  stop(): void {}
  cancel(): void {}
  getStatus(): VoiceProviderState {
    return "unavailable";
  }
}
