import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  Maximize2,
  Sparkles,
  Keyboard,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { DEFAULT_SHOP_ID, mandliApi } from "../api/client";
import { enqueuePendingOperation, parseOfflineCommand } from "../api/offlineSync";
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

  useEffect(() => {
    setLanguage(fallbackVoice);
  }, [fallbackVoice]);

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

    // Offline local fallback when network or offline mode selected
    if (!isOnline || processingMode === "offline") {
      const cmd = parseOfflineCommand(trimmed, activeLang);
      setIsProcessing(false);
      if (cmd.missing_fields.length > 0) {
        setOfflinePendingCmd(null);
        setPipeline({
          state: "clarifying",
          language: activeLang,
          command: cmd,
          command_hash: null,
          clarification_question: `Please include customer name & amount (for example: Ramesh, 850 rupees).`,
          readback_text: `Please tell me the ${cmd.missing_fields.join(" and ")}.`,
          response_text: `Please tell me the ${cmd.missing_fields.join(" and ")}.`,
          transaction: null,
          query_result: null,
          reminder: null,
          idempotent_replay: false,
          extractor_mode: "offline_browser_local_parser",
          llm_notice: "Offline mode — saved entries sync automatically when connected.",
        });
        return;
      }
      setOfflinePendingCmd(cmd);
      const readback = `Offline Entry: Record ${cmd.intent.replace("_", " ")} of ${formatINR(
        cmd.total_amount_paise
      )}${cmd.customer ? ` for ${cmd.customer}` : ""}. Confirm to save?`;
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
        llm_notice: "Offline mode — saved on this device until connected.",
      });
      speakAndNote(readback, activeLang);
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
      speakAndNote(resp.readback_text, resp.language || activeLang);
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

    // Offline IndexedDB Queue path
    if (offlinePendingCmd) {
      const cmd = edited || offlinePendingCmd;
      await enqueuePendingOperation({
        operation_id: generateUuid(),
        shop_id: DEFAULT_SHOP_ID,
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
        items: [],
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
      speakAndNote(res.response_text, res.language);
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
      speakAndNote(res.response_text, res.language);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Cancel failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const activeInputStatus = !isOnline
    ? "Offline Entry"
    : processingMode === "offline"
      ? "Offline Mode"
      : externalDictation
        ? "Keyboard Voice Typing"
        : isListening
          ? "Listening..."
          : sttSupported
            ? "Mic Ready"
            : "Type or Tap Sample";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-extrabold text-slate-900">{t.voiceDeskTitle}</h2>
          <p className="text-xs md:text-sm text-slate-500">{t.voiceDeskSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setVoiceOnlyOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
        >
          <Maximize2 className="h-4 w-4" />
          Voice-Only Fullscreen
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      <div className="lg:col-span-6 space-y-5">
      {/* Controls Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Language</label>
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
                  void submitUtterance(pipeline.command.raw_utterance, "manual_entry", speechConfidence, nextLang);
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-900"
            >
              <option value="en-IN">English (en-IN)</option>
              <option value="hi-IN">हिन्दी Hindi (hi-IN)</option>
              <option value="te-IN">తెలుగు Telugu (te-IN)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Processing Mode</label>
            <select
              value={processingMode}
              onChange={(e) => setProcessingMode(e.target.value as ProcessingMode)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-900"
            >
              <option value="automatic">Automatic (Recommended)</option>
              <option value="online">Online Voice</option>
              <option value="offline">Offline / Local Queue</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Active Input Status</label>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-indigo-700 truncate">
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
            className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-4 shadow-md transition-all active:scale-95 ${
              isListening
                ? "border-rose-300 bg-rose-600 text-white animate-pulse"
                : "border-indigo-200 bg-indigo-600 text-white hover:bg-indigo-700"
            }`}
            aria-label={isListening ? "Stop Recording" : "Start Recording"}
          >
            {isListening ? <MicOff className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
            <span className="mt-1 text-[10px] font-bold uppercase">{isListening ? "Stop" : "Speak"}</span>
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
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <button
                type="submit"
                disabled={isProcessing || !(interimText || inputText).trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={externalDictation}
                  onChange={(e) => setExternalDictation(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <Keyboard className="h-3.5 w-3.5" />
                Using keyboard voice typing
              </label>
              {!sttSupported && (
                <span className="text-amber-700 font-medium">
                  Type or tap a sample command below
                </span>
              )}
            </div>
          </form>
        </div>

        {/* Sample Voice Chips */}
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-2">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            Try instant demo commands (English, हिन्दी, తెలుగు):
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
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 text-left"
              >
                <span className="font-bold text-indigo-600 mr-1">{s.label}:</span>
                {s.utterance}
              </button>
            ))}
          </div>
        </div>
      </div>

      </div>

      <div className="lg:col-span-6 space-y-5">
      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {ttsNotice && (
        <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs text-slate-600">
          {ttsNotice}
        </div>
      )}

      {/* Pipeline State Output */}
      {pipeline?.state === "awaiting_confirmation" && pipeline.command && (
        <UnderstandingCard
          command={pipeline.command}
          readbackText={pipeline.readback_text}
          inputSource={lastSource}
          busy={isProcessing}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
          onReplayReadback={(txt) => speakAndNote(txt, pipeline.language)}
        />
      )}

      {pipeline && pipeline.state !== "awaiting_confirmation" && (
        <div
          className={`rounded-2xl border p-5 shadow-sm ${
            pipeline.state === "committed"
              ? "border-emerald-200 bg-emerald-50"
              : pipeline.state === "cancelled"
                ? "border-slate-200 bg-slate-100"
                : pipeline.state === "clarifying"
                  ? "border-amber-300 bg-amber-50"
                  : pipeline.state === "error"
                    ? "border-rose-200 bg-rose-50"
                    : "border-indigo-200 bg-white"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
              {pipeline.state === "committed" && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              <span>{pipeline.state.replace(/_/g, " ")}</span>
              {pipeline.idempotent_replay && (
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] text-indigo-700">
                  Already Saved
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => speakAndNote(pipeline.response_text, pipeline.language)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
            >
              <Volume2 className="h-3.5 w-3.5" /> Speak
            </button>
          </div>
          <p className="mt-2 text-base font-bold text-slate-900">{pipeline.response_text}</p>

          {/* Render query records table if present */}
          {pipeline.query_result?.records && Array.isArray(pipeline.query_result.records) && pipeline.query_result.records.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-bold">Name / Item</th>
                    <th className="px-3 py-2 font-bold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pipeline.query_result.records.slice(0, 8).map((rec: any, idx: number) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        {rec.name || rec.item_name || "Record"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {rec.outstanding_paise != null && `Balance: ${formatINR(rec.outstanding_paise)}`}
                        {rec.stock_quantity != null && `Stock: ${rec.stock_quantity} ${rec.unit || ""}`}
                        {rec.revenue_paise != null && `Sold ${rec.quantity} ${rec.unit || ""} (${formatINR(rec.revenue_paise)})`}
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
        <div className="hidden lg:flex rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center flex-col items-center justify-center text-slate-500">
          <Mic className="h-10 w-10 text-indigo-300 mb-3" />
          <div className="text-sm font-bold text-slate-700">Ready for Your Voice or Text Instruction</div>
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
