import React from "react";
import { X, Mic, Globe, Check } from "lucide-react";
import { SCHEDULED_LANGUAGES } from "../i18n/translations";

interface Props {
  open: boolean;
  selectedLocale: string;
  onSelect: (locale: string) => void;
  onClose: () => void;
}

export const LanguagePickerModal: React.FC<Props> = ({
  open,
  selectedLocale,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  const voiceReady = SCHEDULED_LANGUAGES.filter((l) => l.voiceSupported);
  const uiReady = SCHEDULED_LANGUAGES.filter((l) => !l.voiceSupported);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Choose Your Language (22 Scheduled Languages + English)
              </h2>
              <p className="text-xs text-slate-500">
                Interface labels switch instantly across all 23 Indian languages. Full voice input &amp; readback is active for Telugu, Hindi, and English.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
            aria-label="Close Language Picker"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Voice + UI Active (3 Languages) */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            <Mic className="h-4 w-4" />
            Full Voice + Interface Active (3 Languages)
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {voiceReady.map((lang) => {
              const active = selectedLocale === lang.locale;
              return (
                <button
                  key={lang.locale}
                  type="button"
                  onClick={() => {
                    onSelect(lang.locale);
                    onClose();
                  }}
                  className={`flex items-center justify-between rounded-2xl border p-3.5 text-left transition-all ${
                    active
                      ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-100"
                      : "border-emerald-200 bg-emerald-50/40 hover:border-indigo-400"
                  }`}
                >
                  <div>
                    <div className="text-base font-extrabold text-slate-900">{lang.nativeName}</div>
                    <div className="text-xs font-semibold text-slate-600">{lang.name} · Voice Ready</div>
                  </div>
                  {active && <Check className="h-5 w-5 text-indigo-600 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* All Other Scheduled Languages (20 Languages) */}
        <div className="space-y-2.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Interface Translated · Voice Coming Soon (20 Scheduled Languages)
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {uiReady.map((lang) => {
              const active = selectedLocale === lang.locale;
              return (
                <button
                  key={lang.locale}
                  type="button"
                  dir={lang.direction}
                  onClick={() => {
                    onSelect(lang.locale);
                    onClose();
                  }}
                  className={`flex items-center justify-between rounded-xl border p-3 text-left transition-all ${
                    active
                      ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-100"
                      : "border-slate-200 bg-slate-50 hover:border-indigo-300"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-slate-900">{lang.nativeName}</div>
                    <div className="truncate text-[11px] text-slate-500">{lang.name} · UI Only</div>
                  </div>
                  {active && <Check className="h-4 w-4 text-indigo-600 shrink-0 ml-1" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
