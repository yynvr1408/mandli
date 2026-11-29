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
  FileText,
} from "lucide-react";
import { getActiveShopId, mandliApi } from "../api/client";
import { enqueuePendingOperation, loadOfflineCatalog, parseOfflineCommand } from "../api/offlineSync";
import { CustomerReceiptModal } from "../components/CustomerReceiptModal";
import { ItemCategoryBadge } from "../components/StatusBadges";
import { getLanguagePack, translateItemLabel } from "../i18n/translations";
import type {
  DailySummary,
  ExtractedCommand,
  LanguageLocale,
  Transaction,
  VoicePipelineResponse,
} from "../types/mandli";
import { formatINR, generateUuid } from "../utils/format";
import { startCloudAudioRecording, type CloudRecordingSession } from "../voice/AudioRecorder";
import { playCancelTone, playPromptBeep, playSuccessChime } from "../voice/Earcons";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildSimpleCounterIntention } from "../voice/intentionBuilders";
import { WebSpeechProvider } from "../voice/SpeechProvider";
import { preemptAutoVoice, speakSmart, stopSpeaking } from "../voice/TtsService";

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
  const { publishIntention } = useIntentionGuide();
  const [language, setLanguage] = useState<LanguageLocale>(
    uiPack.voiceSupported ? (uiPack.locale as LanguageLocale) : uiPack.voiceLocaleFallback
  );

  useEffect(() => {
    const p = getLanguagePack(uiLanguage);
    setLanguage(p.voiceSupported ? (p.locale as LanguageLocale) : p.voiceLocaleFallback);
  }, [uiLanguage]);

  useEffect(() => {
    const { intentionLabel, displayText, spokenText } = buildSimpleCounterIntention(
      language,
      uiLanguage
    );
    publishIntention({
      route: "/simple",
      signature: `${language}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: language,
    });
  }, [language, uiLanguage, publishIntention]);

  const [autoListenYesNo, setAutoListenYesNo] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [quickText, setQuickText] = useState("");
  const [pipeline, setPipeline] = useState<VoicePipelineResponse | null>(null);
  const [offlinePendingCmd, setOfflinePendingCmd] = useState<ExtractedCommand | null>(null);
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [hisaabBusy, setHisaabBusy] = useState(false);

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
      const catalog = await loadOfflineCatalog(getActiveShopId());
      const cmd = parseOfflineCommand(trimmed, lang, catalog);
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
          shop_id: getActiveShopId(),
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
          items: offlinePendingCmd.item
            ? [
                {
                  item_name: offlinePendingCmd.item,
                  quantity: String(offlinePendingCmd.quantity || 1),
                  unit: offlinePendingCmd.unit || "pcs",
                  unit_price_paise:
                    offlinePendingCmd.unit_price_paise || offlinePendingCmd.total_amount_paise || 0,
                },
              ]
            : [],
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
    if (hisaabBusy) return;
    preemptAutoVoice();
    setHisaabBusy(true);
    setStatusNotice(null);
    try {
      const data = await mandliApi.getSpokenBriefing(language);
      setSummary(data.summary);
      const res = await speakSmart(data.briefing_text, language, isOnline);
      setStatusNotice(data.briefing_text + (res.reason ? ` (${res.reason})` : ""));
    } catch {
      setStatusNotice("Could not load today's spoken briefing.");
    } finally {
      setHisaabBusy(false);
    }
  };

  const speakSingleNumber = async (label: string, paise: number) => {
    await speakSmart(`${label}: ${formatINR(paise)}`, language, isOnline);
  };

  const getVisualIntentStyle = (intent: string) => {
    if (intent === "sale" || intent === "repayment") {
      return {
        bg: "bg-secondary-container/35 border-primary",
        badge: "bg-primary text-white",
        icon: ArrowDownLeft,
        label: intent === "repayment" ? "Cash In (Repayment)" : "Cash / UPI Sale",
      };
    }
    if (intent === "credit_sale") {
      return {
        bg: "bg-tertiary-fixed/50 border-udhaar",
        badge: "bg-tertiary-container text-white",
        icon: BookOpen,
        label: "Udhaar (Credit)",
      };
    }
    if (intent === "expense") {
      return {
        bg: "bg-tertiary-fixed/60 border-tertiary",
        badge: "bg-tertiary text-white",
        icon: ArrowUpRight,
        label: "Expense Out",
      };
    }
    return {
      bg: "bg-surface-low border-primary-container",
      badge: "bg-primary-container text-white",
      icon: Package,
      label: intent.replace(/_/g, " "),
    };
  };

  const activeStep =
    pipeline?.state === "committed" || pipeline?.state === "query_answered"
      ? 4
      : pipeline?.state === "awaiting_confirmation"
        ? 3
        : pipeline?.state === "clarifying" || isProcessing
          ? 2
          : 1;

  const pipelineSteps = [
    { num: 1, label: t.stepSpeak },
    { num: 2, label: t.stepReadBack },
    { num: 3, label: t.stepConfirm },
    { num: 4, label: t.stepSaved },
  ];

  return (
    <div className="space-y-5">
      {/* 4-Step Live Core Flow Pipeline Indicator */}
      <div
        data-testid="core-flow-pipeline"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-outline-variant/60 bg-surface-lowest p-2.5 shadow-sm"
      >
        {pipelineSteps.map((step) => {
          const isDone = activeStep > step.num || (step.num === 4 && activeStep === 4);
          const isCurrent = activeStep === step.num && !(step.num === 4 && activeStep === 4);
          return (
            <div
              key={step.num}
              data-step-state={isDone ? "done" : isCurrent ? "active" : "idle"}
              className={`rounded-xl px-3 py-2 text-xs font-extrabold text-center transition-colors border ${
                isDone
                  ? "bg-secondary-container/70 border-secondary/40 text-primary"
                  : isCurrent
                    ? "bg-primary border-primary text-white shadow-sm"
                    : "bg-surface-low border-outline-variant/40 text-on-surface-variant"
              }`}
            >
              {step.label}
            </div>
          );
        })}
      </div>

      {/* Top Language Pills + Auto-Listen Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant/60 bg-surface-lowest p-4 shadow-sm">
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
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-low text-on-surface hover:bg-surface-container"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-on-surface-variant cursor-pointer">
          <input
            type="checkbox"
            checked={autoListenYesNo}
            onChange={(e) => setAutoListenYesNo(e.target.checked)}
            className="rounded border-outline-variant text-primary focus:ring-primary"
          />
          Auto-listen Yes/No after readback
        </label>
      </div>

      {/* Desktop 2-Column Web Workspace / Mobile Stacked App Counter */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12 items-start">
        {/* Left Column: Deep Forest Ambient Mic Console + Quick Phrases */}
        <div className="md:col-span-6 space-y-5">
          <div className="rounded-3xl bg-gradient-to-b from-primary-deep to-primary p-6 md:p-8 text-center text-white shadow-xl space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-secondary-fixed">
                Zero-Reading Voice Counter
              </span>
              <h1 className="mt-2 text-xl md:text-2xl font-display font-extrabold">
                {isListening
                  ? t.listening
                  : isProcessing
                    ? t.thinking
                    : t.tapAndSpeak}
              </h1>
            </div>

            <div className="flex justify-center py-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => (isListening ? stopVoiceCapture() : startVoiceCapture())}
                className={`flex h-40 w-40 flex-col items-center justify-center rounded-full border-4 shadow-2xl transition-all active:scale-95 ${
                  isListening
                    ? "border-tertiary-fixed bg-tertiary-container animate-pulse"
                    : "border-secondary-fixed bg-gradient-to-br from-secondary to-primary-container hover:brightness-110"
                }`}
                aria-label={isListening ? t.cancel : t.speakNow}
              >
                {isListening ? <MicOff className="h-12 w-12" /> : <Mic className="h-12 w-12" />}
                <span className="mt-2 text-xs font-extrabold uppercase tracking-wider">
                  {isListening ? t.close : t.speakNow}
                </span>
              </button>
            </div>

            {transcript && (
              <div className="rounded-2xl bg-white/10 px-4 py-2.5 text-sm font-medium text-secondary-fixed">
                “{transcript}”
              </div>
            )}

            <button
              type="button"
              disabled={hisaabBusy}
              onClick={() => void hearTodaysHisaab()}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-secondary-fixed px-5 py-3.5 text-base font-extrabold text-primary shadow-md hover:brightness-95 disabled:opacity-60 transition-all"
            >
              <Volume2 className="h-5 w-5" />
              {hisaabBusy ? t.thinking : t.hearHisaab}
            </button>
          </div>

          <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-4 space-y-3 shadow-sm">
            <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface-variant">
              <Sparkles className="h-3.5 w-3.5 text-secondary" />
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
                  className="rounded-full border border-outline-variant/60 bg-surface-low px-3 py-1.5 text-xs font-semibold text-on-surface hover:border-primary hover:bg-surface-container transition-colors"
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
                className="flex-1 rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={isProcessing || !quickText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40 hover:bg-primary-container"
              >
                <Send className="h-4 w-4" />
                Go
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Visual Story Confirmation Card + Spoken Response + Live Summary Tiles */}
        <div className="md:col-span-6 space-y-5">
          {pipeline?.state === "awaiting_confirmation" && pipeline.command && (() => {
            const style = getVisualIntentStyle(pipeline.command.intent);
            const Icon = style.icon;
            return (
              <div className={`rounded-3xl border-2 p-5 shadow-lg space-y-4 ${style.bg}`}>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold uppercase ${style.badge}`}
                  >
                    <Icon className="h-4 w-4" />
                    {style.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => void speakSmart(pipeline.readback_text, pipeline.language, isOnline)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-surface-lowest px-3 py-2 text-xs font-extrabold text-primary shadow-sm border border-outline-variant/60"
                  >
                    <Volume2 className="h-4 w-4" />
                    Hear Again
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-surface-lowest p-4 shadow-sm border border-outline-variant/40">
                  <div className="flex items-center gap-3">
                    {pipeline.command.item ? (
                      <ItemCategoryBadge name={pipeline.command.item} />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container text-primary">
                        <User className="h-6 w-6" />
                      </div>
                    )}
                    <div>
                      <div className="text-lg font-display font-extrabold text-on-surface">
                        {pipeline.command.customer ||
                          (pipeline.command.item ? translateItemLabel(pipeline.command.item, uiLanguage) : style.label)}
                      </div>
                      {pipeline.command.quantity != null && (
                        <div className="text-sm font-bold text-on-surface-variant tabular-nums">
                          {pipeline.command.quantity} {pipeline.command.unit || ""}{" "}
                          {pipeline.command.item ? translateItemLabel(pipeline.command.item, uiLanguage) : ""}
                        </div>
                      )}
                    </div>
                  </div>
                  {pipeline.command.total_amount_paise != null && (
                    <div className="text-3xl font-display font-extrabold text-primary tabular-nums">
                      {formatINR(pipeline.command.total_amount_paise)}
                    </div>
                  )}
                </div>

                <p className="text-sm font-bold text-on-surface text-center">{pipeline.readback_text}</p>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleDecision("confirm")}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-primary py-4 text-white shadow-md hover:bg-primary-container active:scale-95 transition-all"
                  >
                    <ThumbsUp className="h-7 w-7" />
                    <span className="text-base font-extrabold">
                      {activeLangMeta.yesWord} · {t.save}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleDecision("cancel")}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-tertiary-container py-4 text-white shadow-md hover:opacity-95 active:scale-95 transition-all"
                  >
                    <ThumbsDown className="h-7 w-7" />
                    <span className="text-base font-extrabold">
                      {activeLangMeta.noWord} · {t.cancel}
                    </span>
                  </button>
                </div>
              </div>
            );
          })()}

          {pipeline && pipeline.state !== "awaiting_confirmation" && (
            <div
              className={`rounded-2xl border p-4 shadow-sm space-y-3 ${
                pipeline.state === "committed"
                  ? "border-secondary/30 bg-secondary-container/40"
                  : pipeline.state === "cancelled"
                    ? "border-outline-variant bg-surface-high"
                    : "border-outline-variant/60 bg-surface-lowest"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-base font-bold text-on-surface">{pipeline.response_text}</p>
                <button
                  type="button"
                  onClick={() => void speakSmart(pipeline.response_text, pipeline.language, isOnline)}
                  className="rounded-xl bg-surface-lowest p-2.5 shadow-sm border border-outline-variant/60 shrink-0 text-primary"
                  aria-label="Speak response"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>

              {pipeline.state === "committed" && pipeline.transaction && (
                <button
                  type="button"
                  onClick={() => setReceiptTx(pipeline.transaction)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white hover:bg-primary-container"
                >
                  <FileText className="h-4 w-4" />
                  {t.digitalBillReceipt}
                </button>
              )}
            </div>
          )}

          {!pipeline && (
            <div className="hidden md:flex rounded-3xl border border-dashed border-outline-variant bg-surface-lowest p-8 text-center flex-col items-center justify-center text-on-surface-variant">
              <Volume2 className="h-10 w-10 text-secondary mb-3" />
              <div className="text-sm font-bold text-on-surface">{t.confirmEntry}</div>
              <p className="mt-1 text-xs max-w-sm">{t.voiceDeskSubtitle}</p>
            </div>
          )}

          {statusNotice && (
            <div className="rounded-xl border border-outline-variant/60 bg-surface-lowest px-4 py-3 text-xs font-semibold text-on-surface-variant">
              {statusNotice}
            </div>
          )}

          {summary && (
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => void speakSingleNumber(t.todaySales, summary.total_sales_paise)}
                className="rounded-2xl border border-secondary/30 bg-secondary-container/40 p-4 text-left hover:bg-secondary-container/60 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-primary">
                  <span className="truncate">{t.filterSales}</span>
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                </div>
                <div className="mt-1 text-lg font-display font-extrabold text-primary tabular-nums">
                  {formatINR(summary.total_sales_paise)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => void speakSingleNumber(t.cashCollected, summary.cash_collected_paise)}
                className="rounded-2xl border border-outline-variant/60 bg-surface-lowest p-4 text-left hover:bg-surface-container transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-on-surface-variant">
                  <span className="truncate">{t.cashInLabel}</span>
                  <Volume2 className="h-3.5 w-3.5 text-primary shrink-0" />
                </div>
                <div className="mt-1 text-lg font-display font-extrabold text-on-surface tabular-nums">
                  {formatINR(summary.cash_collected_paise)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => void speakSingleNumber(t.pendingUdhaar, summary.outstanding_credit_paise)}
                className="rounded-2xl border border-udhaar/30 bg-tertiary-fixed/50 p-4 text-left hover:bg-tertiary-fixed transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-tertiary">
                  <span className="truncate">{t.navUdhaar}</span>
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                </div>
                <div className="mt-1 text-lg font-display font-extrabold text-tertiary-container tabular-nums">
                  {formatINR(summary.outstanding_credit_paise)}
                </div>
              </button>
            </div>
          )}
        </div>
      </div>

      <CustomerReceiptModal
        open={Boolean(receiptTx)}
        onClose={() => setReceiptTx(null)}
        uiLanguage={uiLanguage}
        transaction={receiptTx}
      />
    </div>
  );
};
