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

  private pickNotice(language: string, en: string, hi: string, te: string): string {
    if (language.startsWith("te")) return te;
    if (language.startsWith("hi")) return hi;
    return en;
  }

  start(language: string, callbacks: SpeechCallbacks): void {
    const Ctor = getWebSpeechCtor();
    if (!Ctor) {
      this.status = "unavailable";
      callbacks.onStateChange?.("unavailable");
      callbacks.onError(
        this.pickNotice(
          language,
          "Voice mic is unavailable in this browser. Type below or use your keyboard microphone.",
          "इस ब्राउज़र में माइक उपलब्ध नहीं है। नीचे टाइप करें या कीबोर्ड माइक इस्तेमाल करें।",
          "ఈ బ్రౌజర్‌లో మైక్ అందుబాటులో లేదు. కింద టైప్ చేయండి లేదా కీబోర్డ్ మైక్ వాడండి."
        )
      );
      return;
    }
    if (!this.isOnline()) {
      this.status = "unavailable";
      callbacks.onStateChange?.("unavailable");
      callbacks.onError(
        this.pickNotice(
          language,
          "You are offline — please type your entry below to save it on this device.",
          "अभी इंटरनेट बंद है — इस फोन पर सेव करने के लिए नीचे टाइप करें।",
          "ప్రస్తుతం ఆఫ్లైన్‌లో ఉన్నారు — ఈ పరికరంలో సేవ్ చేయడానికి కింద టైప్ చేయండి."
        )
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
        "not-allowed": this.pickNotice(
          language,
          "Microphone permission denied. Allow mic access or type below.",
          "माइक की अनुमति बंद है। अनुमति दें या नीचे टाइप करें।",
          "మైక్ అనుమతి లేదు. అనుమతి ఇవ్వండి లేదా కింద టైప్ చేయండి."
        ),
        "no-speech": this.pickNotice(
          language,
          "No speech heard. Tap Speak and talk clearly, or type below.",
          "कोई आवाज़ नहीं सुनी। फिर से बोलें या नीचे टाइप करें।",
          "మాట వినిపించలేదు. మళ్ళీ చెప్పండి లేదా కింద టైప్ చేయండి."
        ),
        network: this.pickNotice(
          language,
          "Could not reach voice service. Type below or try again.",
          "वॉइस सेवा से संपर्क नहीं हुआ। नीचे टाइप करें या फिर कोशिश करें।",
          "వాయిస్ సేవకు కనెక్ట్ కాలేదు. కింద టైప్ చేయండి లేదా మళ్ళీ ప్రయత్నించండి."
        ),
        "audio-capture": this.pickNotice(
          language,
          "No microphone found. Type below or tap a quick command.",
          "कोई माइक नहीं मिला। नीचे टाइप करें या उदाहरण चुनें।",
          "మైక్ కనిపించలేదు. కింద టైప్ చేయండి లేదా ఉదాహరణ నొక్కండి."
        ),
      };
      callbacks.onError(
        humanMap[errCode] ||
          this.pickNotice(
            language,
            `Speech recognition error (${errCode}). Use text fallback below.`,
            `आवाज़ पहचानने में त्रुटि हुई (${errCode})। नीचे टाइप करें।`,
            `మాట గుర్తించడంలో లోపం (${errCode}). కింద టైప్ చేయగలరు.`
          )
      );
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
      callbacks.onError(
        this.pickNotice(
          language,
          "Could not start microphone capture. Please try again or use text input.",
          "माइक शुरू नहीं हो सका। फिर से कोशिश करें या नीचे टाइप करें।",
          "మైక్ ప్రారంభించలేకపోయాము. మళ్ళీ ప్రయత్నించండి లేదా కింద టైప్ చేయండి."
        )
      );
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
  start(language: string, callbacks: SpeechCallbacks): void {
    callbacks.onStateChange?.("unavailable");
    callbacks.onError(
      language.startsWith("te")
        ? "వెబ్‌లో వాయిస్ రికార్డింగ్‌కు ఇంటర్నెట్ అవసరం. కింద టైప్ చేసి సేవ్ చేయండి."
        : language.startsWith("hi")
          ? "वेब पर वॉइस रिकॉर्डिंग के लिए इंटरनेट ज़रूरी है। कृपया नीचे टाइप करें।"
          : "Voice recording requires an internet connection on web. Please type your entry below."
    );
  }
  stop(): void {}
  cancel(): void {}
  getStatus(): VoiceProviderState {
    return "unavailable";
  }
}
