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
  ListChecks,
  Send,
  FileText,
  X,
} from "lucide-react";
import { getActiveShopId, mandliApi } from "../api/client";
import { enqueuePendingOperation, loadOfflineCatalog, parseOfflineCommand } from "../api/offlineSync";
import { CustomerReceiptModal } from "../components/CustomerReceiptModal";
import { ItemCategoryBadge } from "../components/StatusBadges";
import { getLanguagePack, translateIntentLabel, translateItemLabel } from "../i18n/translations";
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

const CLOSE_COMMAND_PHRASES = new Set([
  "close",
  "close voice",
  "close mic",
  "close microphone",
  "close counter",
  "stop listening",
  "stop voice",
  "stop mic",
  "turn off mic",
  "turn off voice",
  "exit voice",
  "done listening",
  "bye",
  "goodbye",
  "बंद",
  "बंद करो",
  "बंद कर दो",
  "माइक बंद",
  "माइक बंद करो",
  "वॉइस बंद",
  "वॉइस बंद करो",
  "आवाज बंद",
  "आवाज़ बंद",
  "आवाज बंद करो",
  "बस बंद",
  "बस बंद करो",
  "क्लोज",
  "क्लोज करो",
  "క్లోజ్",
  "క్లోజ్ చెయ్యి",
  "క్లోజ్ చేయి",
  "బంద్",
  "బంద్ చెయ్యి",
  "బంద్ చేయి",
  "ఆపు",
  "ఆపెయ్యి",
  "ఆపేయండి",
  "మైక్ ఆపు",
  "మైక్ బంద్",
  "మైక్ బంద్ చెయ్యి",
  "వాయిస్ ఆపు",
  "వాయిస్ క్లోజ్",
]);

function isCloseVoiceCommand(rawText: string): boolean {
  const cleaned = rawText
    .toLowerCase()
    .replace(/[.,!?;:'"()।॥]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return false;
  if (CLOSE_COMMAND_PHRASES.has(cleaned)) return true;
  const words = cleaned.split(" ");
  if (words.length <= 4) {
    for (const phrase of CLOSE_COMMAND_PHRASES) {
      if (cleaned === phrase || (phrase.length >= 5 && cleaned.endsWith(` ${phrase}`))) {
        return true;
      }
    }
  }
  return false;
}

function getCloseAnnouncement(locale: LanguageLocale): string {
  if (locale.startsWith("te")) return "వాయిస్ కౌంటర్ ఆపివేయబడింది.";
  if (locale.startsWith("hi")) return "वॉइस काउंटर बंद किया गया।";
  return "Voice counter closed.";
}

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
  const [handsFreeActive, setHandsFreeActive] = useState(false);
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
  const handsFreeActiveRef = useRef(false);
  const autoListenRef = useRef(autoListenYesNo);
  autoListenRef.current = autoListenYesNo;
  const rearmTimerRef = useRef<number | null>(null);
  const silentWaitCountRef = useRef(0);
  const sttSupported = useMemo(() => webSpeechRef.current.isSupported(), []);

  useEffect(() => {
    mandliApi
      .getDailySummary()
      .then(setSummary)
      .catch(() => {});
  }, [refreshTrigger]);

  const clearRearmTimer = useCallback(() => {
    if (rearmTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(rearmTimerRef.current);
      rearmTimerRef.current = null;
    }
  }, []);

  const stopVoiceCapture = useCallback((discardAudio = false) => {
    clearRearmTimer();
    if (cloudRecRef.current) {
      if (discardAudio) {
        cloudRecRef.current.cancel();
      } else {
        cloudRecRef.current.stop();
      }
      cloudRecRef.current = null;
    }
    if (discardAudio) {
      webSpeechRef.current.cancel();
    } else {
      webSpeechRef.current.stop();
    }
    setIsListening(false);
  }, [clearRearmTimer]);

  useEffect(() => {
    return () => {
      handsFreeActiveRef.current = false;
      clearRearmTimer();
      cloudRecRef.current?.cancel();
      webSpeechRef.current.cancel();
      stopSpeaking();
    };
  }, [clearRearmTimer]);

  const activeLangMeta = LANG_PILLS.find((p) => p.locale === language) || LANG_PILLS[2];

  const closeHandsFreeCounter = useCallback(
    (announceVoice: boolean, langOverride?: LanguageLocale, customMessage?: string) => {
      const targetLang = langOverride || language;
      handsFreeActiveRef.current = false;
      setHandsFreeActive(false);
      silentWaitCountRef.current = 0;
      stopVoiceCapture(true);
      preemptAutoVoice();
      playCancelTone();
      const closedText = customMessage || getCloseAnnouncement(targetLang);
      setStatusNotice(closedText);
      if (announceVoice) {
        void speakSmart(closedText, targetLang, isOnline);
      }
    },
    [isOnline, language, stopVoiceCapture]
  );

  const startVoiceCapture = useCallback(
    (langOverride?: LanguageLocale, keepHandsFree = autoListenRef.current) => {
      const activeLang = langOverride || language;
      clearRearmTimer();
      setStatusNotice(null);
      if (keepHandsFree && autoListenRef.current) {
        handsFreeActiveRef.current = true;
        setHandsFreeActive(true);
      }

      const handleSilentTurn = () => {
        setIsListening(false);
        if (!handsFreeActiveRef.current) return;
        silentWaitCountRef.current += 1;
        if (silentWaitCountRef.current >= 5) {
          closeHandsFreeCounter(
            false,
            activeLang,
            activeLang.startsWith("te")
              ? "మాటలు వినిపించలేదు — మైక్ ఆపబడింది. అవసరమైతే మళ్ళీ నొక్కండి."
              : activeLang.startsWith("hi")
                ? "कोई आवाज़ नहीं सुनी — माइक बंद किया गया। ज़रूरत पर फिर दबाएं।"
                : "No speech heard for a while — mic closed. Tap Speak Now when ready."
          );
          return;
        }
        setStatusNotice(
          activeLang.startsWith("te")
            ? "హ్యాండ్స్-ఫ్రీ సిద్ధంగా ఉంది — మాట్లాడండి లేదా 'క్లోజ్' అని చెప్పండి."
            : activeLang.startsWith("hi")
              ? "हैंड्स-फ़्री चालू है — बोलें या बंद करने के लिए 'बंद करो' कहें।"
              : "Listening hands-free — speak your entry or say 'Close' when done."
        );
        rearmTimerRef.current = window.setTimeout(() => {
          rearmTimerRef.current = null;
          if (handsFreeActiveRef.current) {
            startVoiceCapture(activeLang, true);
          }
        }, 320);
      };

      if (isOnline && cloudSttAvailable) {
        void startCloudAudioRecording(activeLang, {
          onListeningChange: (l) => setIsListening(l),
          onProcessingStart: () => setIsProcessing(true),
          onNoSpeech: handleSilentTurn,
          onTranscript: async (txt) => {
            silentWaitCountRef.current = 0;
            setTranscript(txt);
            setQuickText(txt);
            await runInterpret(txt, activeLang, "online_voice");
          },
          onError: (msg) => {
            handsFreeActiveRef.current = false;
            setHandsFreeActive(false);
            setStatusNotice(msg);
            setIsProcessing(false);
          },
        }).then((session) => {
          if (!handsFreeActiveRef.current && autoListenRef.current && session && keepHandsFree) {
            session.cancel();
            return;
          }
          cloudRecRef.current = session;
        });
        return;
      }

      webSpeechRef.current.start(activeLang, {
        onStateChange: (s) => setIsListening(s === "listening"),
        onInterim: (txt) => setTranscript(txt),
        onNoSpeech: handleSilentTurn,
        onFinal: (finalText, conf) => {
          silentWaitCountRef.current = 0;
          setTranscript(finalText);
          setQuickText(finalText);
          void runInterpret(finalText, activeLang, "online_voice", conf);
        },
        onError: (msg) => {
          handsFreeActiveRef.current = false;
          setHandsFreeActive(false);
          setIsListening(false);
          setStatusNotice(msg);
        },
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, isOnline, cloudSttAvailable, clearRearmTimer, closeHandsFreeCounter]
  );

  const scheduleHandsFreeRearm = useCallback(
    (targetLang: LanguageLocale) => {
      if (!handsFreeActiveRef.current || !autoListenRef.current) return;
      if (!(sttSupported || cloudSttAvailable) || !isOnline) return;
      clearRearmTimer();
      rearmTimerRef.current = window.setTimeout(() => {
        rearmTimerRef.current = null;
        if (handsFreeActiveRef.current && autoListenRef.current) {
          playPromptBeep();
          startVoiceCapture(targetLang, true);
        }
      }, 320);
    },
    [clearRearmTimer, cloudSttAvailable, isOnline, startVoiceCapture, sttSupported]
  );

  const runInterpret = async (
    text: string,
    lang: LanguageLocale,
    source: "online_voice" | "manual_entry",
    conf: number | null = null
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (isCloseVoiceCommand(trimmed)) {
      closeHandsFreeCounter(true, lang);
      return;
    }
    setIsProcessing(true);
    setStatusNotice(null);

    if (!isOnline) {
      const catalog = await loadOfflineCatalog(getActiveShopId());
      const cmd = parseOfflineCommand(trimmed, lang, catalog);
      setIsProcessing(false);
      if (cmd.is_query) {
        setOfflinePendingCmd(null);
        const offlineQaMsg = lang.startsWith("hi")
          ? "पिछला हिसाब या खुले सवाल पूछने के लिए इंटरनेट ज़रूरी है। अभी आप नया सौदा ऑफ़लाइन दर्ज कर सकते हैं।"
          : lang.startsWith("te")
            ? "పాత లెక్కలు లేదా ఇతర ప్రశ్నలకు ఇంటర్నెట్ అవసరం. ఇప్పుడు మీరు కొత్త అమ్మకాలు, బాకీలు ఆఫ్లైన్ లో నమోదు చేయవచ్చు."
            : "Questions about past transactions or shop analytics need an online connection. You can still record new sales, purchases, and udhaar offline!";
        setPipeline({
          state: "query_answered",
          language: lang,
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
          llm_notice: "",
        });
        await speakSmart(offlineQaMsg, lang, false);
        return;
      }
      if (cmd.missing_fields.length > 0) {
        setOfflinePendingCmd(null);
        const ask = lang.startsWith("hi")
          ? "कृपया ग्राहक का नाम और रुपये की राशि बोलें, जैसे रमेश 850 रुपये।"
          : lang.startsWith("te")
            ? "దయచేసి కస్టమర్ పేరు, రూపాయల మొత్తం చెప్పండి, ఉదాహరణకు రమేష్ 850 రూపాయలు."
            : "Please say or type customer and amount, for example Ramesh 850 rupees.";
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
      const amtStr = formatINR(cmd.total_amount_paise);
      const readback = lang.startsWith("hi")
        ? `ऑफ़लाइन एंट्री: ${cmd.customer ? `${cmd.customer} के लिए ` : ""}${amtStr} दर्ज करें। सेव करें?`
        : lang.startsWith("te")
          ? `ఆఫ్లైన్ నమోదు: ${cmd.customer ? `${cmd.customer} పేరుతో ` : ""}${amtStr}. సేవ్ చేయాలా?`
          : `Offline Entry: Record ${cmd.intent.replace("_", " ")} of ${amtStr}${cmd.customer ? ` for ${cmd.customer}` : ""}. Confirm?`;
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
        scheduleHandsFreeRearm((res.language as LanguageLocale) || lang);
      });
      if (!spokenRes.spoken && spokenRes.reason) {
        setStatusNotice(spokenRes.reason);
      }
    } catch (err) {
      setStatusNotice(
        err instanceof Error
          ? err.message
          : lang.startsWith("te")
            ? "మాటను ప్రాసెస్ చేయలేకపోయాము."
            : lang.startsWith("hi")
              ? "आवाज़ समझ नहीं सके।"
              : "Could not process speech."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDecision = async (decision: "confirm" | "cancel") => {
    if (!pipeline) return;
    stopVoiceCapture(true);
    stopSpeaking();
    setIsProcessing(true);
    try {
      if (offlinePendingCmd) {
        if (decision === "cancel") {
          setOfflinePendingCmd(null);
          playCancelTone();
          const cancelledMsg = language.startsWith("te")
            ? "రద్దు చేయబడింది. ఏమీ సేవ్ చేయలేదు."
            : language.startsWith("hi")
              ? "रद्द किया गया। कुछ सेव नहीं हुआ।"
              : "Cancelled. Nothing saved.";
          setPipeline({
            ...pipeline,
            state: "cancelled",
            response_text: cancelledMsg,
            readback_text: cancelledMsg,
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
        const savedLocalMsg = language.startsWith("te")
          ? "ఈ ఫోన్‌లో సేవ్ అయింది. నెట్ వచ్చిన వెంటనే సింక్ అవుతుంది."
          : language.startsWith("hi")
            ? "इस फोन में सेव हो गया। इंटरनेट आते ही सिंक हो जाएगा।"
            : "Saved on this device. Will sync automatically when online.";
        setPipeline({
          ...pipeline,
          state: "committed",
          response_text: savedLocalMsg,
          readback_text: savedLocalMsg,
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
      await speakSmart(res.response_text, res.language || language, isOnline, () => {
        scheduleHandsFreeRearm((res.language as LanguageLocale) || language);
      });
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
      setStatusNotice(
        language.startsWith("te")
          ? "ఈరోజు లెక్కల సారాంశాన్ని లోడ్ చేయలేకపోయాము."
          : language.startsWith("hi")
            ? "आज का हिसाब सुनने में दिक्कत आई।"
            : "Could not load today's spoken briefing."
      );
    } finally {
      setHisaabBusy(false);
    }
  };

  const speakSingleNumber = async (label: string, paise: number) => {
    await speakSmart(`${label}: ${formatINR(paise)}`, language, isOnline);
  };

  const getVisualIntentStyle = (intent: string) => {
    const localizedLabel = translateIntentLabel(intent, uiLanguage);
    if (intent === "sale" || intent === "repayment") {
      return {
        bg: "bg-secondary-container/35 border-primary",
        badge: "bg-primary text-white",
        icon: ArrowDownLeft,
        label: localizedLabel,
      };
    }
    if (intent === "credit_sale") {
      return {
        bg: "bg-tertiary-fixed/50 border-udhaar",
        badge: "bg-tertiary-container text-white",
        icon: BookOpen,
        label: localizedLabel,
      };
    }
    if (intent === "expense") {
      return {
        bg: "bg-tertiary-fixed/60 border-tertiary",
        badge: "bg-tertiary text-white",
        icon: ArrowUpRight,
        label: localizedLabel,
      };
    }
    return {
      bg: "bg-surface-low border-primary-container",
      badge: "bg-primary-container text-white",
      icon: Package,
      label: localizedLabel,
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
      {/* 4-Step Segmented Core Flow Progress Bar */}
      <div
        data-testid="core-flow-pipeline"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl border border-outline-variant bg-surface-lowest p-1.5 shadow-card"
      >
        {pipelineSteps.map((step) => {
          const isDone = activeStep > step.num || (step.num === 4 && activeStep === 4);
          const isCurrent = activeStep === step.num && !(step.num === 4 && activeStep === 4);
          return (
            <div
              key={step.num}
              data-step-state={isDone ? "done" : isCurrent ? "active" : "idle"}
              className={`rounded-lg px-3 py-2 text-xs font-semibold text-center transition-colors border ${
                isDone
                  ? "bg-secondary-container border-secondary/30 text-primary"
                  : isCurrent
                    ? "bg-primary border-primary text-white"
                    : "bg-surface-low border-transparent text-on-surface-variant"
              }`}
            >
              {step.label}
            </div>
          );
        })}
      </div>

      {/* Language & Hands-Free Session Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-lowest p-3.5 shadow-card">
        <div className="flex items-center gap-1.5">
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
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                language === pill.locale
                  ? "bg-primary text-white"
                  : "bg-surface-low text-on-surface hover:bg-surface-container"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-variant cursor-pointer">
          <input
            type="checkbox"
            checked={autoListenYesNo}
            onChange={(e) => {
              const checked = e.target.checked;
              setAutoListenYesNo(checked);
              if (!checked && handsFreeActiveRef.current) {
                closeHandsFreeCounter(false);
              }
            }}
            className="rounded border-outline-variant text-primary focus:ring-primary"
          />
          {language.startsWith("te")
            ? "హ్యాండ్స్-ఫ్రీ మోడ్ ('క్లోజ్' అనే వరకు వినండి)"
            : language.startsWith("hi")
              ? "हैंड्स-फ़्री मोड ('बंद करो' कहने तक चालू)"
              : "Hands-free continuous mode (waits until you say 'Close')"}
        </label>
      </div>

      {/* Desktop 2-Column Workspace / Mobile Counter */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12 items-start">
        {/* Left Column: Hardware-Grade Counter Voice Console */}
        <div className="md:col-span-6 space-y-4">
          <div className="rounded-xl bg-primary-deep border border-primary-container/60 p-6 text-center text-white shadow-card space-y-5">
            <div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${
                  handsFreeActive || isListening
                    ? "bg-secondary-fixed text-primary"
                    : "bg-white/10 text-secondary-container"
                }`}
              >
                {handsFreeActive || isListening
                  ? language.startsWith("te")
                    ? "హ్యాండ్స్-ఫ్రీ ఆన్ · ఆపడానికి 'క్లోజ్' చెప్పండి"
                    : language.startsWith("hi")
                      ? "हैंड्स-फ़्री चालू · रोकने के लिए 'बंद करो' कहें"
                      : "Hands-Free Active · Say 'Close' to stop"
                  : language.startsWith("te")
                    ? "వాయిస్ కౌంటర్ సిద్ధం"
                    : language.startsWith("hi")
                      ? "वॉइस काउंटर तैयार"
                      : "Counter Voice Ready"}
              </span>
              <h1 className="mt-2.5 text-xl md:text-2xl font-display font-bold tracking-tight text-white">
                {isListening
                  ? t.listening
                  : isProcessing
                    ? t.thinking
                    : handsFreeActive
                      ? language.startsWith("te")
                        ? "జవాబు పూర్తయ్యాక మైక్ మళ్ళీ ఆన్ అవుతుంది..."
                        : language.startsWith("hi")
                          ? "बोलने के बाद माइक फिर चालू रहेगा..."
                          : "Hands-free session open — waiting for next voice..."
                      : t.tapAndSpeak}
              </h1>
            </div>

            <div className="flex flex-col items-center justify-center gap-3 py-1">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => (isListening ? stopVoiceCapture(false) : startVoiceCapture())}
                className={`flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 shadow-lg transition-all active:scale-95 ${
                  isListening
                    ? "border-tertiary-fixed bg-tertiary-container animate-pulse"
                    : "border-secondary/60 bg-primary hover:bg-primary-container"
                }`}
                aria-label={isListening ? t.save : t.speakNow}
              >
                {isListening ? <MicOff className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
                <span className="mt-2 px-2 text-[11px] font-bold uppercase tracking-wider">
                  {isListening ? t.listening : t.speakNow}
                </span>
              </button>

              {(isListening || handsFreeActive) && (
                <button
                  type="button"
                  onClick={() => closeHandsFreeCounter(false)}
                  data-testid="close-voice-control"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-tertiary-container transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                  {language.startsWith("te")
                    ? `${t.close} · వాయిస్ ఆపు`
                    : language.startsWith("hi")
                      ? `${t.close} · माइक बंद`
                      : `${t.close} Voice`}
                </button>
              )}
            </div>

            {transcript && (
              <div className="rounded-lg bg-white/10 px-3.5 py-2 text-sm font-medium text-secondary-fixed">
                “{transcript}”
              </div>
            )}

            <button
              type="button"
              disabled={hisaabBusy}
              onClick={() => void hearTodaysHisaab()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-surface-lowest px-4 py-3 text-sm font-semibold text-primary hover:bg-surface-low disabled:opacity-60 transition-colors"
            >
              <Volume2 className="h-4 w-4 text-primary" />
              {hisaabBusy ? t.thinking : t.hearHisaab}
            </button>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-lowest p-4 space-y-3 shadow-card">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
              <ListChecks className="h-3.5 w-3.5 text-primary" />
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
                  className="rounded-full border border-outline-variant bg-surface-low px-3 py-1.5 text-xs font-semibold text-on-surface hover:border-primary hover:bg-surface-container transition-colors"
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
                placeholder={
                  language.startsWith("te")
                    ? "మాట్లాడండి లేదా ఇక్కడ టైప్ చేయండి..."
                    : language.startsWith("hi")
                      ? "यहाँ लिखें या बोलकर दर्ज करें..."
                      : "Type or dictate via keyboard..."
                }
                className="flex-1 rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={isProcessing || !quickText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40 hover:bg-primary-container"
              >
                <Send className="h-4 w-4" />
                {language.startsWith("te") ? "నమోదు" : language.startsWith("hi") ? "दर्ज करें" : "Go"}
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
              <div className={`rounded-xl border border-outline-variant border-l-4 bg-surface-lowest p-5 shadow-card space-y-4 ${pipeline.command.intent === "credit_sale" || pipeline.command.intent === "expense" ? "border-l-udhaar" : "border-l-primary"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${style.badge}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {style.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => void speakSmart(pipeline.readback_text, pipeline.language, isOnline)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-surface-low px-3 py-1.5 text-xs font-semibold text-primary border border-outline-variant hover:bg-surface-container transition-colors"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    {language.startsWith("te")
                      ? "మళ్ళీ వినండి"
                      : language.startsWith("hi")
                        ? "फिर से सुनें"
                        : "Hear Again"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-surface-low p-4 border border-outline-variant/80">
                  <div className="flex items-center gap-3">
                    {pipeline.command.item ? (
                      <ItemCategoryBadge name={pipeline.command.item} />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container text-primary">
                        <User className="h-5 w-5" />
                      </div>
                    )}
                    <div>
                      <div className="text-lg font-display font-bold text-on-surface">
                        {pipeline.command.customer ||
                          (pipeline.command.item ? translateItemLabel(pipeline.command.item, uiLanguage) : style.label)}
                      </div>
                      {pipeline.command.quantity != null && (
                        <div className="text-sm font-medium text-on-surface-variant tabular-nums">
                          {pipeline.command.quantity} {pipeline.command.unit || ""}{" "}
                          {pipeline.command.item ? translateItemLabel(pipeline.command.item, uiLanguage) : ""}
                        </div>
                      )}
                    </div>
                  </div>
                  {pipeline.command.total_amount_paise != null && (
                    <div className="text-3xl font-display font-bold text-primary tabular-nums">
                      {formatINR(pipeline.command.total_amount_paise)}
                    </div>
                  )}
                </div>

                <p className="text-sm font-medium text-on-surface text-center">{pipeline.readback_text}</p>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleDecision("confirm")}
                    className="flex items-center justify-center gap-2 rounded-lg bg-primary py-3.5 text-white hover:bg-primary-container active:scale-95 transition-all"
                  >
                    <ThumbsUp className="h-5 w-5" />
                    <span className="text-sm font-semibold">
                      {activeLangMeta.yesWord} · {t.save}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleDecision("cancel")}
                    className="flex items-center justify-center gap-2 rounded-lg border border-udhaar/30 bg-tertiary-fixed py-3.5 text-tertiary hover:bg-tertiary-fixed/80 active:scale-95 transition-all"
                  >
                    <ThumbsDown className="h-5 w-5" />
                    <span className="text-sm font-semibold">
                      {activeLangMeta.noWord} · {t.cancel}
                    </span>
                  </button>
                </div>
              </div>
            );
          })()}

          {pipeline && pipeline.state !== "awaiting_confirmation" && (
            <div
              className={`rounded-xl border p-4 shadow-card space-y-3 ${
                pipeline.state === "committed"
                  ? "border-secondary/30 bg-secondary-container"
                  : pipeline.state === "cancelled"
                    ? "border-outline-variant bg-surface-low"
                    : "border-outline-variant bg-surface-lowest"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm md:text-base font-semibold text-on-surface">{pipeline.response_text}</p>
                <button
                  type="button"
                  onClick={() => void speakSmart(pipeline.response_text, pipeline.language, isOnline)}
                  className="rounded-lg bg-surface-lowest p-2 border border-outline-variant shrink-0 text-primary hover:bg-surface-low"
                  aria-label="Speak response"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>

              {pipeline.state === "committed" && pipeline.transaction && (
                <button
                  type="button"
                  onClick={() => setReceiptTx(pipeline.transaction)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-container"
                >
                  <FileText className="h-4 w-4" />
                  {t.digitalBillReceipt}
                </button>
              )}
            </div>
          )}

          {!pipeline && (
            <div className="hidden md:flex rounded-xl border border-dashed border-outline-variant bg-surface-lowest p-8 text-center flex-col items-center justify-center text-on-surface-variant">
              <Volume2 className="h-8 w-8 text-secondary mb-2.5" />
              <div className="text-sm font-semibold text-on-surface">{t.confirmEntry}</div>
              <p className="mt-1 text-xs max-w-sm">{t.voiceDeskSubtitle}</p>
            </div>
          )}

          {statusNotice && (
            <div className="rounded-xl border border-outline-variant bg-surface-lowest px-4 py-3 text-xs font-semibold text-on-surface-variant">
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
                className="rounded-xl border border-outline-variant bg-surface-lowest p-4 text-left hover:bg-surface-container transition-colors"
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
