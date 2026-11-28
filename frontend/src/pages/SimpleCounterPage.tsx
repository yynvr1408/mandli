import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Volume2,
  ThumbsUp,
  ThumbsDown,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Package,
  User,
  Sparkles,
  Send,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { enqueuePendingOperation, parseOfflineCommand } from "../api/offlineSync";
import { getLanguagePack } from "../i18n/translations";
import type { DailySummary, ExtractedCommand, LanguageLocale, VoicePipelineResponse } from "../types/mandli";
import { formatINR, generateUuid } from "../utils/format";
import { startCloudAudioRecording, type CloudRecordingSession } from "../voice/AudioRecorder";
import { playCancelTone, playPromptBeep, playSuccessChime } from "../voice/Earcons";
import { WebSpeechProvider } from "../voice/SpeechProvider";
import { speakSmart, stopSpeaking } from "../voice/TtsService";

interface Props {
  isOnline: boolean;
  cloudSttAvailable: boolean;
  uiLanguage: string;
  onDataChanged: () => void;
  refreshTrigger: number;
}

const LANG_PILLS: Array<{ locale: LanguageLocale; label: string; yesWord: string; noWord: string }> = [
  { locale: "te-IN", label: "తెలుగు", yesWord: "అవును", noWord: "కాదు" },
  { locale: "hi-IN", label: "हिन्दी", yesWord: "हाँ", noWord: "नहीं" },
  { locale: "en-IN", label: "English", yesWord: "Yes", noWord: "No" },
];

export const SimpleCounterPage: React.FC<Props> = ({
  isOnline,
  cloudSttAvailable,
  uiLanguage,
  onDataChanged,
  refreshTrigger,
}) => {
  const uiPack = getLanguagePack(uiLanguage);
  const t = uiPack.strings;
  const [language, setLanguage] = useState<LanguageLocale>(
    uiPack.voiceSupported ? (uiPack.locale as LanguageLocale) : uiPack.voiceLocaleFallback
  );

  useEffect(() => {
    const p = getLanguagePack(uiLanguage);
    setLanguage(p.voiceSupported ? (p.locale as LanguageLocale) : p.voiceLocaleFallback);
  }, [uiLanguage]);
  const [autoListenYesNo, setAutoListenYesNo] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [quickText, setQuickText] = useState("");
  const [pipeline, setPipeline] = useState<VoicePipelineResponse | null>(null);
  const [offlinePendingCmd, setOfflinePendingCmd] = useState<ExtractedCommand | null>(null);
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const webSpeechRef = useRef(new WebSpeechProvider());
  const cloudRecRef = useRef<CloudRecordingSession | null>(null);
  const sttSupported = useMemo(() => webSpeechRef.current.isSupported(), []);

  useEffect(() => {
    mandliApi
      .getDailySummary()
      .then(setSummary)
      .catch(() => {});
  }, [refreshTrigger]);

  useEffect(() => {
    return () => {
      cloudRecRef.current?.stop();
      webSpeechRef.current.cancel();
      stopSpeaking();
    };
  }, []);

  const activeLangMeta = LANG_PILLS.find((p) => p.locale === language) || LANG_PILLS[2];

  const startVoiceCapture = useCallback(
    (langOverride?: LanguageLocale) => {
      const activeLang = langOverride || language;
      setStatusNotice(null);

      if (isOnline && cloudSttAvailable) {
        void startCloudAudioRecording(activeLang, {
          onListeningChange: (l) => setIsListening(l),
          onProcessingStart: () => setIsProcessing(true),
          onTranscript: async (txt) => {
            setTranscript(txt);
            setQuickText(txt);
            await runInterpret(txt, activeLang, "online_voice");
          },
          onError: (msg) => {
            setStatusNotice(msg);
            setIsProcessing(false);
          },
        }).then((session) => {
          cloudRecRef.current = session;
        });
        return;
      }

      // Default: Browser Web Speech API
      webSpeechRef.current.start(activeLang, {
        onStateChange: (s) => setIsListening(s === "listening"),
        onInterim: (txt) => setTranscript(txt),
        onFinal: (finalText, conf) => {
          setTranscript(finalText);
          setQuickText(finalText);
          void runInterpret(finalText, activeLang, "online_voice", conf);
        },
        onError: (msg) => {
          setIsListening(false);
          setStatusNotice(msg);
        },
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, isOnline, cloudSttAvailable]
  );

  const stopVoiceCapture = () => {
    if (cloudRecRef.current) {
      cloudRecRef.current.stop();
      cloudRecRef.current = null;
      return;
    }
    webSpeechRef.current.stop();
    setIsListening(false);
  };

  const runInterpret = async (
    text: string,
    lang: LanguageLocale,
    source: "online_voice" | "manual_entry",
    conf: number | null = null
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setIsProcessing(true);
    setStatusNotice(null);

    if (!isOnline) {
      const cmd = parseOfflineCommand(trimmed, lang);
      setIsProcessing(false);
      if (cmd.missing_fields.length > 0) {
        setOfflinePendingCmd(null);
        const ask = `Please say or type customer & amount (e.g. Ramesh 850 rupees).`;
        setPipeline({
          state: "clarifying",
          language: lang,
          command: cmd,
          command_hash: null,
          clarification_question: ask,
          readback_text: ask,
          response_text: ask,
          transaction: null,
          query_result: null,
          reminder: null,
          idempotent_replay: false,
          extractor_mode: "offline_browser_local_parser",
          llm_notice: "",
        });
        playPromptBeep();
        return;
      }
      setOfflinePendingCmd(cmd);
      const readback = `Offline Entry: Record ${cmd.intent.replace("_", " ")} of ${formatINR(
        cmd.total_amount_paise
      )}${cmd.customer ? ` for ${cmd.customer}` : ""}. Confirm?`;
      setPipeline({
        state: "awaiting_confirmation",
        language: lang,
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
        llm_notice: "",
      });
      await speakSmart(readback, lang, false);
      return;
    }

    try {
      const res = await mandliApi.interpretVoice({
        session_id: "simple-counter",
        utterance: trimmed,
        language: lang,
        output_language: lang,
        processing_mode: "automatic",
        input_source: source,
        speech_confidence: conf,
      });
      setOfflinePendingCmd(null);
      setPipeline(res);
      if (res.state === "committed") {
        playSuccessChime();
        onDataChanged();
      } else if (res.state === "cancelled") {
        playCancelTone();
      } else if (res.state === "clarifying") {
        playPromptBeep();
      }

      const spokenRes = await speakSmart(res.readback_text, res.language || lang, isOnline, () => {
        // Hands-free loop: automatically listen for Yes/No confirmation right after readback!
        if (
          res.state === "awaiting_confirmation" &&
          autoListenYesNo &&
          (sttSupported || cloudSttAvailable) &&
          isOnline
        ) {
          playPromptBeep();
          startVoiceCapture((res.language as LanguageLocale) || lang);
        }
      });
      if (!spokenRes.spoken && spokenRes.reason) {
        setStatusNotice(spokenRes.reason);
      }
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : "Could not process speech.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDecision = async (decision: "confirm" | "cancel") => {
    if (!pipeline) return;
    stopVoiceCapture();
    stopSpeaking();
    setIsProcessing(true);
    try {
      if (offlinePendingCmd) {
        if (decision === "cancel") {
          setOfflinePendingCmd(null);
          playCancelTone();
          setPipeline({
            ...pipeline,
            state: "cancelled",
            response_text: "Cancelled. Nothing saved.",
            readback_text: "Cancelled.",
          });
          return;
        }
        await enqueuePendingOperation({
          operation_id: generateUuid(),
          shop_id: "demo-kirana-001",
          device_id: "web-browser-offline",
          client_event_time: new Date().toISOString(),
          type: (["sale", "purchase", "credit_sale", "repayment", "expense"].includes(offlinePendingCmd.intent)
            ? offlinePendingCmd.intent
            : "sale") as any,
          customer_name: offlinePendingCmd.customer,
          total_amount_paise: offlinePendingCmd.total_amount_paise || 0,
          payment_method: offlinePendingCmd.payment_method,
          raw_utterance: offlinePendingCmd.raw_utterance,
          language: offlinePendingCmd.language,
          source_mode: "offline_local_queue",
          notes: offlinePendingCmd.notes,
          items: [],
          sync_status: "pending",
        });
        setOfflinePendingCmd(null);
        playSuccessChime();
        setPipeline({
          ...pipeline,
          state: "committed",
          response_text: "Saved on this device. Will sync automatically when online.",
          readback_text: "Saved locally.",
        });
        onDataChanged();
        return;
      }

      const res = await mandliApi.confirmVoice({
        session_id: "simple-counter",
        operation_id: generateUuid(),
        command_hash: pipeline.command_hash || "cancel",
        decision,
      });
      setPipeline(res);
      if (res.state === "committed") {
        playSuccessChime();
        onDataChanged();
      } else {
        playCancelTone();
      }
      await speakSmart(res.response_text, res.language || language, isOnline);
    } finally {
      setIsProcessing(false);
    }
  };

  const hearTodaysHisaab = async () => {
    setStatusNotice(null);
    try {
      const data = await mandliApi.getSpokenBriefing(language);
      setSummary(data.summary);
      const res = await speakSmart(data.briefing_text, language, isOnline);
      setStatusNotice(data.briefing_text + (res.reason ? ` (${res.reason})` : ""));
    } catch {
      setStatusNotice("Could not load today's spoken briefing.");
    }
  };

  const speakSingleNumber = async (label: string, paise: number) => {
    const txt =
      language === "hi-IN"
        ? `${label}: ${formatINR(paise)}`
        : language === "te-IN"
          ? `${label}: ${formatINR(paise)}`
          : `${label}: ${formatINR(paise)}`;
    await speakSmart(txt, language, isOnline);
  };

  const getVisualIntentStyle = (intent: string) => {
    if (intent === "sale" || intent === "repayment") {
      return {
        bg: "bg-emerald-50 border-emerald-400",
        badge: "bg-emerald-600 text-white",
        icon: ArrowDownLeft,
        label: intent === "repayment" ? "Cash In (Repayment)" : "Cash / UPI Sale",
      };
    }
    if (intent === "credit_sale") {
      return {
        bg: "bg-amber-50 border-amber-400",
        badge: "bg-amber-600 text-white",
        icon: BookOpen,
        label: "Udhaar (Credit)",
      };
    }
    if (intent === "expense") {
      return {
        bg: "bg-rose-50 border-rose-400",
        badge: "bg-rose-600 text-white",
        icon: ArrowUpRight,
        label: "Expense Out",
      };
    }
    return {
      bg: "bg-indigo-50 border-indigo-400",
      badge: "bg-indigo-600 text-white",
      icon: Package,
      label: intent.replace(/_/g, " "),
    };
  };

  return (
    <div className="space-y-6">
      {/* Top Language Pills + Auto-Listen Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          {LANG_PILLS.map((pill) => (
            <button
              key={pill.locale}
              type="button"
              onClick={() => {
                setLanguage(pill.locale);
                if (
                  pipeline &&
                  (pipeline.state === "awaiting_confirmation" || pipeline.state === "query_answered") &&
                  pipeline.command?.raw_utterance &&
                  isOnline &&
                  !offlinePendingCmd
                ) {
                  void runInterpret(pipeline.command.raw_utterance, pill.locale, "manual_entry");
                }
              }}
              className={`rounded-xl px-4 py-2 text-sm font-extrabold transition-colors ${
                language === pill.locale
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={autoListenYesNo}
            onChange={(e) => setAutoListenYesNo(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          Auto-listen Yes/No after readback
        </label>
      </div>

      {/* Desktop 2-Column Web Workspace / Mobile Stacked App Counter */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12 items-start">
        {/* Left Column: Mic Desk + Fallback Input */}
        <div className="md:col-span-6 space-y-5">
          <div className="rounded-3xl bg-gradient-to-b from-slate-900 to-indigo-950 p-6 md:p-8 text-center text-white shadow-xl space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-200">
                Simple Voice Counter
              </span>
              <h2 className="mt-2 text-xl md:text-2xl font-extrabold">
                {isListening
                  ? t.listening
                  : isProcessing
                    ? "Understanding..."
                    : t.tapAndSpeak}
              </h2>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => (isListening ? stopVoiceCapture() : startVoiceCapture())}
                className={`flex h-36 w-36 flex-col items-center justify-center rounded-full border-4 shadow-2xl transition-transform active:scale-95 ${
                  isListening
                    ? "border-rose-300 bg-rose-600 animate-pulse"
                    : "border-indigo-300 bg-indigo-600 hover:bg-indigo-500"
                }`}
                aria-label={isListening ? "Stop Speaking" : "Start Speaking"}
              >
                {isListening ? <MicOff className="h-12 w-12" /> : <Mic className="h-12 w-12" />}
                <span className="mt-1.5 text-xs font-extrabold uppercase tracking-wider">
                  {isListening ? "Stop" : "Speak"}
                </span>
              </button>
            </div>

            {transcript && (
              <div className="rounded-2xl bg-white/10 px-4 py-2.5 text-sm font-medium text-indigo-100">
                “{transcript}”
              </div>
            )}

            <button
              type="button"
              onClick={hearTodaysHisaab}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-5 py-3.5 text-base font-extrabold text-slate-950 shadow-md hover:bg-emerald-400"
            >
              <Volume2 className="h-5 w-5" />
              {t.hearHisaab}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              {language === "te-IN"
                ? "త్వరిత వాయిస్ ఉదాహరణలు (తెలుగు):"
                : language === "hi-IN"
                  ? "तुरंत बोलें या दबाएं (हिन्दी):"
                  : "Quick voice phrases or text entry:"}
            </div>
            <div className="flex flex-wrap gap-2">
              {(language === "te-IN"
                ? [
                    { lang: "te-IN" as LanguageLocale, text: "రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను." },
                    { lang: "te-IN" as LanguageLocale, text: "రమేష్ 500 రూపాయలు కట్టాడు." },
                    { lang: "te-IN" as LanguageLocale, text: "ఎవరు ఎక్కువ బాకీ ఉన్నారు?" },
                    { lang: "te-IN" as LanguageLocale, text: "ఈరోజు అమ్మకాలు ఎంత?" },
                  ]
                : language === "hi-IN"
                  ? [
                      { lang: "hi-IN" as LanguageLocale, text: "रमेश ने 850 रुपये का सामान उधार लिया।" },
                      { lang: "hi-IN" as LanguageLocale, text: "रमेश ने 500 रुपये चुकाए।" },
                      { lang: "hi-IN" as LanguageLocale, text: "सबसे ज्यादा उधार किसका है?" },
                      { lang: "hi-IN" as LanguageLocale, text: "आज कितनी बिक्री हुई?" },
                    ]
                  : [
                      { lang: "en-IN" as LanguageLocale, text: "Ramesh took 850 rupees of groceries on credit." },
                      { lang: "en-IN" as LanguageLocale, text: "Ramesh paid 500 rupees." },
                      { lang: "en-IN" as LanguageLocale, text: "Who owes me the most?" },
                      { lang: "en-IN" as LanguageLocale, text: "What is low on stock?" },
                    ]
              ).map((chip) => (
                <button
                  key={chip.text}
                  type="button"
                  onClick={() => {
                    setLanguage(chip.lang);
                    setTranscript(chip.text);
                    void runInterpret(chip.text, chip.lang, "manual_entry");
                  }}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50"
                >
                  {chip.text}
                </button>
              ))}
            </div>

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void runInterpret(quickText, language, "manual_entry");
              }}
            >
              <input
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder="Type or dictate via keyboard..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={isProcessing || !quickText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                Go
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Confirmation Tile + Spoken Response + Tap-to-Hear Tiles */}
        <div className="md:col-span-6 space-y-5">
          {pipeline?.state === "awaiting_confirmation" && pipeline.command && (() => {
            const style = getVisualIntentStyle(pipeline.command.intent);
            const Icon = style.icon;
            return (
              <div className={`rounded-3xl border-2 p-5 shadow-lg space-y-4 ${style.bg}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold uppercase ${style.badge}`}>
                    <Icon className="h-4 w-4" />
                    {style.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => void speakSmart(pipeline.readback_text, pipeline.language, isOnline)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-slate-800 shadow-sm"
                  >
                    <Volume2 className="h-4 w-4 text-indigo-600" />
                    Hear Again
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
                      {pipeline.command.customer ? <User className="h-6 w-6" /> : <Package className="h-6 w-6" />}
                    </div>
                    <div>
                      <div className="text-lg font-extrabold text-slate-900">
                        {pipeline.command.customer || pipeline.command.item || style.label}
                      </div>
                      {pipeline.command.quantity != null && (
                        <div className="text-sm font-bold text-slate-500">
                          {pipeline.command.quantity} {pipeline.command.unit || ""} {pipeline.command.item || ""}
                        </div>
                      )}
                    </div>
                  </div>
                  {pipeline.command.total_amount_paise != null && (
                    <div className="text-3xl font-black text-slate-900">
                      {formatINR(pipeline.command.total_amount_paise)}
                    </div>
                  )}
                </div>

                <p className="text-sm font-bold text-slate-800 text-center">{pipeline.readback_text}</p>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleDecision("confirm")}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-emerald-600 py-4 text-white shadow-md hover:bg-emerald-700 active:scale-95"
                  >
                    <ThumbsUp className="h-7 w-7" />
                    <span className="text-base font-extrabold">{activeLangMeta.yesWord} · {t.save}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleDecision("cancel")}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-rose-600 py-4 text-white shadow-md hover:bg-rose-700 active:scale-95"
                  >
                    <ThumbsDown className="h-7 w-7" />
                    <span className="text-base font-extrabold">{activeLangMeta.noWord} · {t.cancel}</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {pipeline && pipeline.state !== "awaiting_confirmation" && (
            <div
              className={`rounded-2xl border p-4 shadow-sm flex items-center justify-between gap-3 ${
                pipeline.state === "committed"
                  ? "border-emerald-300 bg-emerald-50"
                  : pipeline.state === "cancelled"
                    ? "border-slate-300 bg-slate-100"
                    : "border-indigo-200 bg-white"
              }`}
            >
              <p className="text-base font-bold text-slate-900">{pipeline.response_text}</p>
              <button
                type="button"
                onClick={() => void speakSmart(pipeline.response_text, pipeline.language, isOnline)}
                className="rounded-xl bg-white p-2.5 shadow-sm border border-slate-200 shrink-0"
                aria-label="Speak response"
              >
                <Volume2 className="h-5 w-5 text-indigo-600" />
              </button>
            </div>
          )}

          {!pipeline && (
            <div className="hidden md:flex rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center flex-col items-center justify-center text-slate-500">
              <Volume2 className="h-10 w-10 text-indigo-300 mb-3" />
              <div className="text-sm font-bold text-slate-700">Live Voice Confirmation &amp; Readback</div>
              <p className="mt-1 text-xs max-w-sm">
                Speak a sale, purchase, udhaar credit, or question on the left. Mandli will read it back and ask your confirmation here.
              </p>
            </div>
          )}

          {statusNotice && (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-slate-700">
              {statusNotice}
            </div>
          )}

          {summary && (
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => void speakSingleNumber("Today Sales", summary.total_sales_paise)}
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left hover:bg-emerald-100"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-800">
                  <span>Sales</span>
                  <Volume2 className="h-3.5 w-3.5" />
                </div>
                <div className="mt-1 text-lg font-black text-emerald-950">{formatINR(summary.total_sales_paise)}</div>
              </button>

              <button
                type="button"
                onClick={() => void speakSingleNumber("Cash Collected", summary.cash_collected_paise)}
                className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-left hover:bg-indigo-100"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-indigo-800">
                  <span>Cash In</span>
                  <Volume2 className="h-3.5 w-3.5" />
                </div>
                <div className="mt-1 text-lg font-black text-indigo-950">{formatINR(summary.cash_collected_paise)}</div>
              </button>

              <button
                type="button"
                onClick={() => void speakSingleNumber("Pending Udhaar", summary.outstanding_credit_paise)}
                className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left hover:bg-amber-100"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-amber-800">
                  <span>Udhaar</span>
                  <Volume2 className="h-3.5 w-3.5" />
                </div>
                <div className="mt-1 text-lg font-black text-amber-950">{formatINR(summary.outstanding_credit_paise)}</div>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
