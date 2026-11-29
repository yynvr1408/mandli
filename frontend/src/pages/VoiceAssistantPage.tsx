import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  Maximize2,
  ListChecks,
  Keyboard,
  AlertCircle,
  CheckCircle2,
  MessageSquare,
} from "lucide-react";
import { getActiveShopId, mandliApi } from "../api/client";
import { enqueuePendingOperation, loadOfflineCatalog, parseOfflineCommand } from "../api/offlineSync";
import { UnderstandingCard } from "../components/UnderstandingCard";
import { VoiceOnlyOverlay } from "../components/VoiceOnlyOverlay";
import { getLanguagePack } from "../i18n/translations";
import type {
  ExtractedCommand,
  InputSource,
  LanguageLocale,
  ProcessingMode,
  VoicePipelineResponse,
} from "../types/mandli";
import { formatINR, generateUuid } from "../utils/format";
import { startCloudAudioRecording, type CloudRecordingSession } from "../voice/AudioRecorder";
import { playCancelTone, playSuccessChime } from "../voice/Earcons";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildVoiceDeskIntention } from "../voice/intentionBuilders";
import { OnDeviceOfflineSpeechStub, WebSpeechProvider } from "../voice/SpeechProvider";
import { speakSmart } from "../voice/TtsService";

interface Props {
  isOnline: boolean;
  cloudSttAvailable: boolean;
  uiLanguage: string;
  onDataChanged: () => void;
}

export const VoiceAssistantPage: React.FC<Props> = ({
  isOnline,
  cloudSttAvailable,
  uiLanguage,
  onDataChanged,
}) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const fallbackVoice: LanguageLocale = pack.voiceSupported
    ? (pack.locale as LanguageLocale)
    : pack.voiceLocaleFallback;

  const [language, setLanguage] = useState<LanguageLocale>(fallbackVoice);
  const { publishIntention } = useIntentionGuide();

  useEffect(() => {
    setLanguage(fallbackVoice);
  }, [fallbackVoice]);

  useEffect(() => {
    const { intentionLabel, displayText, spokenText } = buildVoiceDeskIntention(
      language,
      uiLanguage
    );
    publishIntention({
      route: "/voice",
      signature: `${language}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: language,
    });
  }, [language, uiLanguage, publishIntention]);

  const [processingMode, setProcessingMode] = useState<ProcessingMode>("automatic");
  const [externalDictation, setExternalDictation] = useState(false);
  const [voiceOnlyOpen, setVoiceOnlyOpen] = useState(false);

  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [speechConfidence, setSpeechConfidence] = useState<number | null>(null);
  const [lastSource, setLastSource] = useState<InputSource>("manual_entry");

  const [pipeline, setPipeline] = useState<VoicePipelineResponse | null>(null);
  const [offlinePendingCmd, setOfflinePendingCmd] = useState<ExtractedCommand | null>(null);
  const [history, setHistory] = useState<Array<{ utterance: string; reply: string }>>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [samples, setSamples] = useState<Array<{ language: string; label: string; utterance: string }>>([]);

  const webSpeechRef = useRef(new WebSpeechProvider());
  const cloudRecRef = useRef<CloudRecordingSession | null>(null);
  const offlineStubRef = useRef(new OnDeviceOfflineSpeechStub());
  const sttSupported = useMemo(() => webSpeechRef.current.isSupported(), []);

  useEffect(() => {
    mandliApi
      .getVoiceSamples()
      .then((res) => setSamples(res.samples))
      .catch(() => {
        setSamples([
          { language: "en-IN", label: "Credit Sale (EN)", utterance: "Ramesh took 850 rupees of groceries on credit." },
          { language: "hi-IN", label: "Credit Sale (HI)", utterance: "रमेश ने 850 रुपये का सामान उधार लिया।" },
          { language: "te-IN", label: "Credit Sale (TE)", utterance: "రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను." },
        ]);
      });
    return () => {
      cloudRecRef.current?.stop();
      webSpeechRef.current.cancel();
    };
  }, []);

  const speakAndNote = async (text: string, lang: string, state?: string) => {
    if (state === "committed") playSuccessChime();
    if (state === "cancelled") playCancelTone();
    const res = await speakSmart(text, lang, isOnline);
    setTtsNotice(res.spoken ? null : res.reason || null);
  };

  const pushHistory = (utterance: string, reply: string) => {
    setHistory((prev) => [{ utterance, reply }, ...prev].slice(0, 5));
  };

  const submitUtterance = async (
    text: string,
    source: InputSource,
    conf: number | null = null,
    overrideLang?: LanguageLocale
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const activeLang = overrideLang || language;
    setErrorMsg(null);
    setTtsNotice(null);
    setIsProcessing(true);
    setLastSource(source);

    if (!isOnline || processingMode === "offline") {
      const catalog = await loadOfflineCatalog(getActiveShopId());
      const cmd = parseOfflineCommand(trimmed, activeLang, catalog);
      setIsProcessing(false);
      if (cmd.is_query) {
        setOfflinePendingCmd(null);
        const offlineQaMsg = activeLang.startsWith("hi")
          ? "पिछले लेनदेन या खुले सवालों के लिए इंटरनेट ज़रूरी है। अभी आप नया सौदा ऑफ़लाइन दर्ज कर सकते हैं।"
          : activeLang.startsWith("te")
            ? "పాత లెక్కలు లేదా ఇతర ప్రశ్నలకు ఇంటర్నెట్ అవసరం. ఇప్పుడు మీరు కొత్త అమ్మకాలు, బాకీలు ఆఫ్లైన్ లో నమోదు చేయవచ్చు."
            : "History and open-ended shop questions require internet access. Switch online to query past sales or stock, or speak new transactions offline.";
        setPipeline({
          state: "query_answered",
          language: activeLang,
          command: cmd,
          command_hash: null,
          clarification_question: null,
          readback_text: offlineQaMsg,
          response_text: offlineQaMsg,
          transaction: null,
          query_result: null,
          reminder: null,
          idempotent_replay: false,
          extractor_mode: "offline_browser_local_parser",
          llm_notice: activeLang.startsWith("te")
            ? "ఆఫ్లైన్ మోడ్ — నెట్ వచ్చినప్పుడు ఆటోమేటిక్‌గా సింక్ అవుతుంది."
            : activeLang.startsWith("hi")
              ? "ऑफ़लाइन मोड — इंटरनेट आने पर अपने आप सिंक होगा।"
              : "Offline mode — saved entries sync automatically when connected.",
        });
        pushHistory(trimmed, offlineQaMsg);
        void speakAndNote(offlineQaMsg, activeLang);
        return;
      }
      if (cmd.missing_fields.length > 0) {
        setOfflinePendingCmd(null);
        const msg = activeLang.startsWith("hi")
          ? `कृपया ${cmd.missing_fields.join(" और ")} बताएं।`
          : activeLang.startsWith("te")
            ? "దయచేసి కస్టమర్ పేరు మరియు రూపాయల మొత్తం చెప్పండి."
            : `Please tell me the ${cmd.missing_fields.join(" and ")}.`;
        setPipeline({
          state: "clarifying",
          language: activeLang,
          command: cmd,
          command_hash: null,
          clarification_question: msg,
          readback_text: msg,
          response_text: msg,
          transaction: null,
          query_result: null,
          reminder: null,
          idempotent_replay: false,
          extractor_mode: "offline_browser_local_parser",
          llm_notice: activeLang.startsWith("te")
            ? "ఆఫ్లైన్ మోడ్ — నెట్ వచ్చినప్పుడు ఆటోమేటిక్‌గా సింక్ అవుతుంది."
            : activeLang.startsWith("hi")
              ? "ऑफ़लाइन मोड — इंटरनेट आने पर अपने आप सिंक होगा।"
              : "Offline mode — saved entries sync automatically when connected.",
        });
        pushHistory(trimmed, msg);
        return;
      }
      setOfflinePendingCmd(cmd);
      const offlineAmt = formatINR(cmd.total_amount_paise);
      const readback = activeLang.startsWith("hi")
        ? `ऑफ़लाइन एंट्री: ${cmd.customer ? `${cmd.customer} के लिए ` : ""}${offlineAmt}। सेव करें?`
        : activeLang.startsWith("te")
          ? `ఆఫ్లైన్ నమోదు: ${cmd.customer ? `${cmd.customer} పేరుతో ` : ""}${offlineAmt}. సేవ్ చేయాలా?`
          : `Offline Entry: Record ${cmd.intent.replace("_", " ")} of ${offlineAmt}${
              cmd.customer ? ` for ${cmd.customer}` : ""
            }. Confirm to save?`;
      setPipeline({
        state: "awaiting_confirmation",
        language: activeLang,
        command: cmd,
        command_hash: "offline-local-preview",
        clarification_question: null,
        readback_text: readback,
        response_text: readback,
        transaction: null,
        query_result: null,
        reminder: null,
        idempotent_replay: false,
        extractor_mode: "offline_browser_local_parser",
        llm_notice: activeLang.startsWith("te")
          ? "ఆఫ్లైన్ మోడ్ — నెట్ వచ్చే వరకు ఈ ఫోన్‌లోనే సేవ్ అవుతుంది."
          : activeLang.startsWith("hi")
            ? "ऑफ़लाइन मोड — नेटवर्क आने तक इस फोन में सुरक्षित।"
            : "Offline mode — saved on this device until connected.",
      });
      pushHistory(trimmed, readback);
      void speakAndNote(readback, activeLang);
      return;
    }

    try {
      const resp = await mandliApi.interpretVoice({
        utterance: trimmed,
        language: activeLang,
        output_language: activeLang,
        processing_mode: processingMode,
        input_source: source,
        speech_confidence: conf,
      });
      setOfflinePendingCmd(null);
      setPipeline(resp);
      pushHistory(trimmed, resp.response_text);
      void speakAndNote(resp.readback_text, resp.language || activeLang);
      if (resp.state === "committed" || resp.state === "cancelled") {
        onDataChanged();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to interpret instruction.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleMic = () => {
    if (isListening) {
      if (cloudRecRef.current) {
        cloudRecRef.current.stop();
        cloudRecRef.current = null;
      } else {
        webSpeechRef.current.stop();
        setIsListening(false);
      }
      return;
    }
    setErrorMsg(null);
    if (processingMode === "offline" || !isOnline) {
      offlineStubRef.current.start(language, {
        onFinal: () => {},
        onError: (msg) => setErrorMsg(msg),
      });
      return;
    }

    if (cloudSttAvailable) {
      void startCloudAudioRecording(language, {
        onListeningChange: (l) => setIsListening(l),
        onProcessingStart: () => setIsProcessing(true),
        onTranscript: async (finalText) => {
          setInputText(finalText);
          await submitUtterance(finalText, "online_voice", null);
        },
        onError: (msg) => {
          setIsListening(false);
          setIsProcessing(false);
          setErrorMsg(msg);
        },
      }).then((session) => {
        cloudRecRef.current = session;
      });
      return;
    }

    webSpeechRef.current.start(language, {
      onStateChange: (s) => setIsListening(s === "listening"),
      onInterim: (txt) => setInterimText(txt),
      onFinal: (finalText, conf) => {
        setInterimText("");
        setInputText(finalText);
        setSpeechConfidence(conf);
        void submitUtterance(finalText, "online_voice", conf);
      },
      onError: (msg) => {
        setIsListening(false);
        setInterimText("");
        setErrorMsg(msg);
      },
    });
  };

  const handleConfirm = async (edited?: ExtractedCommand) => {
    if (!pipeline) return;
    setIsProcessing(true);
    setErrorMsg(null);

    if (offlinePendingCmd) {
      const cmd = edited || offlinePendingCmd;
      await enqueuePendingOperation({
        operation_id: generateUuid(),
        shop_id: getActiveShopId(),
        device_id: "web-browser-offline",
        client_event_time: new Date().toISOString(),
        type: (["sale", "purchase", "credit_sale", "repayment", "expense"].includes(cmd.intent)
          ? cmd.intent
          : "sale") as any,
        customer_name: cmd.customer,
        total_amount_paise: cmd.total_amount_paise || 0,
        payment_method: cmd.payment_method,
        raw_utterance: cmd.raw_utterance,
        language: cmd.language,
        source_mode: "offline_local_queue",
        notes: cmd.notes,
        items: cmd.item
          ? [
              {
                item_name: cmd.item,
                quantity: String(cmd.quantity || 1),
                unit: cmd.unit || "pcs",
                unit_price_paise: cmd.unit_price_paise || cmd.total_amount_paise || 0,
              },
            ]
          : [],
        sync_status: "pending",
      });
      setOfflinePendingCmd(null);
      setIsProcessing(false);
      setPipeline({
        ...pipeline,
        state: "committed",
        response_text: "Saved on this device. Will sync automatically when connected.",
        readback_text: "Saved on this device.",
      });
      onDataChanged();
      return;
    }

    if (!pipeline.command_hash) {
      setIsProcessing(false);
      return;
    }

    try {
      const res = await mandliApi.confirmVoice({
        operation_id: generateUuid(),
        command_hash: pipeline.command_hash,
        decision: "confirm",
        edited_command: edited,
      });
      setPipeline(res);
      void speakAndNote(res.response_text, res.language, res.state);
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not confirm operation.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancel = async () => {
    if (!pipeline) return;
    if (offlinePendingCmd) {
      setOfflinePendingCmd(null);
      setPipeline({
        ...pipeline,
        state: "cancelled",
        response_text: "Transaction cancelled. Nothing was saved.",
      });
      return;
    }
    setIsProcessing(true);
    try {
      const res = await mandliApi.confirmVoice({
        operation_id: generateUuid(),
        command_hash: pipeline.command_hash || "cancel",
        decision: "cancel",
      });
      setPipeline(res);
      void speakAndNote(res.response_text, res.language, res.state);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Cancel failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const pickVoiceText = (en: string, hi: string, te: string) => {
    if (language.startsWith("te")) return te;
    if (language.startsWith("hi")) return hi;
    return en;
  };

  const activeInputStatus = !isOnline
    ? pickVoiceText("Offline Entry", "ऑफ़लाइन एंट्री", "ఆఫ్లైన్ నమోదు")
    : processingMode === "offline"
      ? pickVoiceText("Offline Mode", "ऑफ़लाइन मोड", "ఆఫ్లైన్ మోడ్")
      : externalDictation
        ? pickVoiceText("Keyboard Voice Typing", "कीबोर्ड वॉइस टाइपिंग", "కీబోర్డ్ వాయిస్ టైపింగ్")
        : isListening
          ? t.listening
          : sttSupported
            ? pickVoiceText("Mic Ready", "माइक तैयार", "మైక్ సిద్ధం")
            : pickVoiceText("Type or Tap Sample", "टाइप करें या उदाहरण चुनें", "టైప్ చేయండి లేదా ఉదాహరణ నొక్కండి");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
            {t.voiceDeskTitle}
          </h1>
          <p className="text-xs md:text-sm text-on-surface-variant">{t.voiceDeskSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setVoiceOnlyOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary-container transition-colors"
        >
          <Maximize2 className="h-4 w-4" />
          {pickVoiceText("Voice-Only Fullscreen", "पूरा वॉइस मोड", "పూర్తి వాయిస్ స్క్రీన్")}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-6 space-y-5">
          {/* Controls Bar */}
          <div className="rounded-xl border border-outline-variant bg-surface-lowest p-5 shadow-sm space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-on-surface-variant mb-1">
                  {pickVoiceText("Language", "भाषा", "భాష")}
                </label>
                <select
                  value={language}
                  onChange={(e) => {
                    const nextLang = e.target.value as LanguageLocale;
                    setLanguage(nextLang);
                    if (
                      pipeline &&
                      (pipeline.state === "awaiting_confirmation" || pipeline.state === "query_answered") &&
                      pipeline.command?.raw_utterance &&
                      isOnline
                    ) {
                      void submitUtterance(
                        pipeline.command.raw_utterance,
                        "manual_entry",
                        speechConfidence,
                        nextLang
                      );
                    }
                  }}
                  className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm font-bold text-on-surface"
                >
                  <option value="en-IN">English (en-IN)</option>
                  <option value="hi-IN">हिन्दी Hindi (hi-IN)</option>
                  <option value="te-IN">తెలుగు Telugu (te-IN)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-on-surface-variant mb-1">
                  {pickVoiceText("Processing Mode", "प्रोसेसिंग मोड", "పనిచేసే విధానం")}
                </label>
                <select
                  value={processingMode}
                  onChange={(e) => setProcessingMode(e.target.value as ProcessingMode)}
                  className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm font-bold text-on-surface"
                >
                  <option value="automatic">
                    {pickVoiceText("Automatic (Recommended)", "स्वचालित (सुझाव)", "ఆటోమేటిక్ (సిఫార్సు)")}
                  </option>
                  <option value="online">
                    {pickVoiceText("Online Voice", "ऑनलाइन वॉइस", "ఆన్‌లైన్ వాయిస్")}
                  </option>
                  <option value="offline">
                    {pickVoiceText("Offline / Local Queue", "ऑफ़लाइन / लोकल क्यू", "ఆఫ్లైన్ / లోకల్ క్యూ")}
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-on-surface-variant mb-1">
                  {pickVoiceText("Input Status", "माइक स्थिति", "ఇన్‌పుట్ స్థితి")}
                </label>
                <div className="rounded-xl border border-secondary/30 bg-secondary-container/40 px-3 py-2.5 text-xs font-extrabold text-primary truncate">
                  {activeInputStatus}
                </div>
              </div>
            </div>

            {/* Big Mic Control + Input Box */}
            <div className="flex flex-col items-center gap-4 pt-2 sm:flex-row">
              <button
                type="button"
                onClick={handleToggleMic}
                disabled={isProcessing}
                className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-4 shadow-lg transition-all active:scale-95 ${
                  isListening
                    ? "border-tertiary-fixed bg-tertiary-container text-white animate-pulse"
                    : "border-secondary/60 bg-primary text-white hover:bg-primary-container"
                }`}
                aria-label={isListening ? "Stop Recording" : "Start Recording"}
              >
                {isListening ? <MicOff className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
                <span className="mt-1 text-[10px] font-extrabold uppercase">
                  {isListening ? pickVoiceText("Stop", "रोकें", "ఆపు") : t.speakNow}
                </span>
              </button>

              <form
                className="flex-1 w-full space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitUtterance(
                    inputText,
                    externalDictation ? "external_dictation" : "manual_entry",
                    null
                  );
                }}
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={interimText || inputText}
                    onChange={(e) => {
                      setInterimText("");
                      setInputText(e.target.value);
                      setSpeechConfidence(null);
                    }}
                    placeholder="Speak or type e.g. 'Ramesh took 850 rupees of groceries on credit.'"
                    className="flex-1 rounded-xl border border-outline-variant bg-surface-low px-4 py-3 text-sm font-medium text-on-surface focus:border-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isProcessing || !(interimText || inputText).trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-primary-container disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Send
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={externalDictation}
                      onChange={(e) => setExternalDictation(e.target.checked)}
                      className="rounded border-outline-variant text-primary focus:ring-primary"
                    />
                    <Keyboard className="h-3.5 w-3.5" />
                    Using keyboard voice typing
                  </label>
                  {!sttSupported && (
                    <span className="text-tertiary font-semibold">Type or tap a sample command below</span>
                  )}
                </div>
              </form>
            </div>

            {/* Sample Voice Chips */}
            <div className="pt-1 border-t border-outline-variant/30">
              <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface-variant mb-2">
                <ListChecks className="h-3.5 w-3.5 text-primary" />
                {pickVoiceText(
                  "Sample commands (English, हिन्दी, తెలుగు):",
                  "तुरंत बोलें या चुनें (English, हिन्दी, తెలుగు):",
                  "నమూనా వాక్యాలు (English, हिन्दी, తెలుగు):"
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {samples.map((s) => (
                  <button
                    key={s.label + s.utterance}
                    type="button"
                    onClick={() => {
                      const targetLang = s.language as LanguageLocale;
                      setLanguage(targetLang);
                      setInputText(s.utterance);
                      setSpeechConfidence(null);
                      void submitUtterance(s.utterance, "manual_entry", null, targetLang);
                    }}
                    className="rounded-full border border-outline-variant bg-surface-low px-3 py-1.5 text-xs font-semibold text-on-surface hover:border-primary hover:bg-surface-container text-left transition-colors"
                  >
                    <span className="font-extrabold text-primary mr-1">{s.label}:</span>
                    {s.utterance}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {history.length > 0 && (
            <div className="rounded-xl border border-outline-variant bg-surface-lowest p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                Recent Voice Desk Turns
              </div>
              <div className="space-y-2">
                {history.map((item, idx) => (
                  <div key={idx} className="rounded-2xl bg-surface-low px-3.5 py-2.5 text-xs space-y-1">
                    <div className="font-bold text-on-surface">“{item.utterance}”</div>
                    <div className="text-on-surface-variant">{item.reply}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-udhaar/40 bg-tertiary-fixed p-4 text-sm text-tertiary">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {ttsNotice && (
            <div className="rounded-xl border border-outline-variant bg-surface-low px-4 py-2.5 text-xs text-on-surface-variant">
              {ttsNotice}
            </div>
          )}

          {pipeline?.state === "awaiting_confirmation" && pipeline.command && (
            <UnderstandingCard
              command={pipeline.command}
              readbackText={pipeline.readback_text}
              inputSource={lastSource}
              uiLanguage={uiLanguage}
              busy={isProcessing}
              onConfirm={handleConfirm}
              onCancel={handleCancel}
              onReplayReadback={(txt) => void speakAndNote(txt, pipeline.language)}
            />
          )}

          {pipeline && pipeline.state !== "awaiting_confirmation" && (
            <div
              className={`rounded-xl border p-5 shadow-sm ${
                pipeline.state === "committed"
                  ? "border-secondary/30 bg-secondary-container/40"
                  : pipeline.state === "cancelled"
                    ? "border-outline-variant bg-surface-high"
                    : pipeline.state === "clarifying"
                      ? "border-udhaar/40 bg-tertiary-fixed/50"
                      : pipeline.state === "error"
                        ? "border-udhaar bg-tertiary-fixed"
                        : "border-outline-variant bg-surface-lowest"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-primary">
                  {pipeline.state === "committed" && <CheckCircle2 className="h-4 w-4 text-secondary" />}
                  <span>{pipeline.state.replace(/_/g, " ")}</span>
                  {pipeline.idempotent_replay && (
                    <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] text-primary">
                      Already Saved
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void speakAndNote(pipeline.response_text, pipeline.language)}
                  className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-lowest px-2.5 py-1 text-xs font-bold text-primary"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Speak
                </button>
              </div>
              <p className="mt-2 text-base font-bold text-on-surface">{pipeline.response_text}</p>

              {pipeline.query_result?.records &&
                Array.isArray(pipeline.query_result.records) &&
                pipeline.query_result.records.length > 0 && (
                  <div className="mt-4 overflow-x-auto rounded-xl border border-outline-variant bg-surface-lowest">
                    <table className="min-w-full text-left text-xs">
                      <thead className="bg-surface-low text-on-surface-variant">
                        <tr>
                          <th className="px-3.5 py-2.5 font-extrabold">Name / Item</th>
                          <th className="px-3.5 py-2.5 font-extrabold">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/30">
                        {pipeline.query_result.records.slice(0, 8).map((rec: any, idx: number) => (
                          <tr key={idx}>
                            <td className="px-3.5 py-2.5 font-bold text-on-surface">
                              {rec.name || rec.item_name || "Record"}
                            </td>
                            <td className="px-3.5 py-2.5 text-on-surface-variant tabular-nums">
                              {rec.outstanding_paise != null && `Balance: ${formatINR(rec.outstanding_paise)}`}
                              {rec.stock_quantity != null && `Stock: ${rec.stock_quantity} ${rec.unit || ""}`}
                              {rec.revenue_paise != null &&
                                `Sold ${rec.quantity} ${rec.unit || ""} (${formatINR(rec.revenue_paise)})`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </div>
          )}

          {!pipeline && !errorMsg && (
            <div className="hidden lg:flex rounded-xl border border-dashed border-outline-variant bg-surface-lowest p-10 text-center flex-col items-center justify-center text-on-surface-variant">
              <Mic className="h-10 w-10 text-secondary mb-3" />
              <div className="text-sm font-bold text-on-surface">
                Ready for Your Voice or Text Instruction
              </div>
              <p className="mt-1 text-xs max-w-sm">
                Try speaking a sale, credit, repayment, or business question on the left to review and confirm it here.
              </p>
            </div>
          )}
        </div>
      </div>

      <VoiceOnlyOverlay
        open={voiceOnlyOpen}
        language={language}
        uiLanguage={uiLanguage}
        onLanguageChange={setLanguage}
        isListening={isListening}
        isProcessing={isProcessing}
        sttSupported={sttSupported}
        isOnline={isOnline}
        transcript={interimText || inputText}
        pipeline={pipeline}
        errorMsg={errorMsg}
        onToggleMic={handleToggleMic}
        onConfirm={() => handleConfirm()}
        onCancel={handleCancel}
        onClose={() => setVoiceOnlyOpen(false)}
        onQuickUtterance={(u) => {
          setInputText(u);
          void submitUtterance(u, "manual_entry", speechConfidence);
        }}
      />
    </div>
  );
};
