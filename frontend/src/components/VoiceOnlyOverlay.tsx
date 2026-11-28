import React from "react";
import { Mic, MicOff, Volume2, X, Check, RotateCcw } from "lucide-react";
import type { LanguageLocale, VoicePipelineResponse } from "../types/mandli";

interface Props {
  open: boolean;
  language: LanguageLocale;
  onLanguageChange: (lang: LanguageLocale) => void;
  isListening: boolean;
  isProcessing: boolean;
  sttSupported: boolean;
  isOnline: boolean;
  transcript: string;
  pipeline: VoicePipelineResponse | null;
  errorMsg: string | null;
  onToggleMic: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  onClose: () => void;
  onQuickUtterance: (utterance: string) => void;
}

export const VoiceOnlyOverlay: React.FC<Props> = ({
  open,
  language,
  onLanguageChange,
  isListening,
  isProcessing,
  sttSupported,
  isOnline,
  transcript,
  pipeline,
  errorMsg,
  onToggleMic,
  onConfirm,
  onCancel,
  onClose,
  onQuickUtterance,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-950 p-5 text-white sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-indigo-400">
            Mandli Voice-Only Mode
          </span>
          <h2 className="text-lg font-bold">Hands-Free Shop Counter Mode</h2>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as LanguageLocale)}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
          >
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">हिन्दी (Hindi)</option>
            <option value="te-IN">తెలుగు (Telugu)</option>
          </select>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 p-2.5 text-slate-300 hover:bg-slate-700"
            aria-label="Exit Voice-Only Mode"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
        {!isOnline && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200">
            Offline speech recognition is not available on this device. Exit Voice-Only mode to type or use offline system dictation.
          </div>
        )}
        {isOnline && !sttSupported && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-950/60 px-4 py-2.5 text-xs text-amber-200">
            Browser Web Speech API is unavailable here. Use a Chrome/Edge browser for live mic, or tap a sample voice command below.
          </div>
        )}

        <button
          type="button"
          onClick={onToggleMic}
          disabled={isProcessing}
          className={`flex h-40 w-40 flex-col items-center justify-center rounded-full border-4 shadow-2xl transition-transform active:scale-95 ${
            isListening
              ? "border-rose-400 bg-rose-600 animate-pulse"
              : "border-indigo-400 bg-indigo-600 hover:bg-indigo-500"
          }`}
        >
          {isListening ? <MicOff className="h-14 w-14" /> : <Mic className="h-14 w-14" />}
          <span className="mt-2 text-sm font-bold">
            {isListening ? "Tap to Stop" : isProcessing ? "Thinking..." : "Tap to Speak"}
          </span>
        </button>

        {transcript && (
          <p className="mt-6 text-lg font-medium text-slate-200">“{transcript}”</p>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-rose-900/60 px-4 py-2.5 text-sm text-rose-200">
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {pipeline && (
          <div className="mt-6 w-full rounded-2xl border border-slate-700 bg-slate-900 p-5 text-left">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400">
              <Volume2 className="h-4 w-4" />
              {pipeline.state.replace(/_/g, " ")}
            </div>
            <p className="mt-2 text-lg font-semibold text-white">{pipeline.response_text}</p>

            {pipeline.state === "awaiting_confirmation" && (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={onConfirm}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-base font-bold text-white hover:bg-emerald-500"
                >
                  <Check className="h-5 w-5" />
                  Yes, Confirm
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-700 py-3.5 text-base font-bold text-white hover:bg-rose-600"
                >
                  <X className="h-5 w-5" />
                  No, Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-wrap justify-center gap-2">
        {[
          "Ramesh took 850 rupees of groceries on credit.",
          "Who owes me the most?",
          "How much did I sell today?",
          "What is low on stock?",
        ].map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => onQuickUtterance(sample)}
            className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:border-indigo-400 hover:text-white"
          >
            {sample}
          </button>
        ))}
      </div>
    </div>
  );
};
