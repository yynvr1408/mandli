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
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-primary-deep p-5 text-white sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-secondary-fixed">
            Mandli Voice-Only Mode
          </span>
          <h2 className="text-lg font-display font-extrabold">Hands-Free Shop Counter</h2>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as LanguageLocale)}
            className="rounded-xl border border-white/20 bg-primary px-3 py-2 text-sm font-semibold text-white"
          >
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">हिन्दी (Hindi)</option>
            <option value="te-IN">తెలుగు (Telugu)</option>
          </select>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white/10 p-2.5 text-white hover:bg-white/20"
            aria-label="Exit Voice-Only Mode"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
        {!isOnline && (
          <div className="mb-4 rounded-xl border border-udhaar/40 bg-tertiary/80 px-4 py-2.5 text-xs text-tertiary-fixed">
            You are offline. Tap a phrase below or exit to type on screen.
          </div>
        )}
        {isOnline && !sttSupported && (
          <div className="mb-4 rounded-xl border border-white/20 bg-primary px-4 py-2.5 text-xs text-secondary-fixed">
            Tap a quick phrase below or speak using your keyboard microphone.
          </div>
        )}

        <button
          type="button"
          onClick={onToggleMic}
          disabled={isProcessing}
          className={`flex h-44 w-44 flex-col items-center justify-center rounded-full border-4 shadow-2xl transition-all active:scale-95 ${
            isListening
              ? "border-tertiary-fixed bg-tertiary-container animate-pulse"
              : "border-secondary-fixed bg-gradient-to-br from-secondary to-primary-container hover:brightness-110"
          }`}
        >
          {isListening ? <MicOff className="h-14 w-14" /> : <Mic className="h-14 w-14" />}
          <span className="mt-2.5 text-sm font-extrabold">
            {isListening ? "Tap to Stop" : isProcessing ? "Thinking..." : "Tap to Speak"}
          </span>
        </button>

        {transcript && (
          <p className="mt-6 text-lg font-medium text-secondary-fixed">“{transcript}”</p>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-tertiary-container/80 px-4 py-2.5 text-sm text-tertiary-fixed">
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {pipeline && (
          <div className="mt-6 w-full rounded-2xl border border-white/15 bg-primary/90 p-5 text-left shadow-xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-secondary-fixed">
              <Volume2 className="h-4 w-4" />
              {pipeline.state.replace(/_/g, " ")}
            </div>
            <p className="mt-2 text-lg font-semibold text-white">{pipeline.response_text}</p>

            {pipeline.state === "awaiting_confirmation" && (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={onConfirm}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-secondary py-3.5 text-base font-bold text-white hover:opacity-95"
                >
                  <Check className="h-5 w-5" />
                  Yes, Confirm
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-tertiary-container py-3.5 text-base font-bold text-white hover:opacity-95"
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
            className="rounded-full border border-white/20 bg-primary/80 px-3.5 py-1.5 text-xs font-semibold text-secondary-container hover:border-secondary-fixed hover:text-white transition-colors"
          >
            {sample}
          </button>
        ))}
      </div>
    </div>
  );
};
