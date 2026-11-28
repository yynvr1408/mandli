import React from "react";
import { X, Mic, Globe, Check } from "lucide-react";
import { getLanguagePack, SCHEDULED_LANGUAGES } from "../i18n/translations";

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

  const pack = getLanguagePack(selectedLocale);
  const t = pack.strings;
  const voiceReady = SCHEDULED_LANGUAGES.filter((l) => l.voiceSupported);
  const uiReady = SCHEDULED_LANGUAGES.filter((l) => !l.voiceSupported);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary-deep/70 p-4 backdrop-blur-sm"
      dir={pack.direction}
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-surface-lowest border border-outline-variant/60 p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant/40 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary-container text-primary">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-display font-extrabold text-on-surface">
                {t.chooseLanguage} (23)
              </h2>
              <p className="text-xs text-on-surface-variant">{t.screenOnlyBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-surface-container p-2 text-on-surface-variant hover:bg-surface-high"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Voice + UI Active (3 Languages) */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-secondary">
            <Mic className="h-4 w-4" />
            {t.voiceAndScreenReady}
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
                      ? "border-primary bg-primary text-white shadow-md"
                      : "border-secondary/30 bg-surface-low text-on-surface hover:border-primary/50 hover:bg-surface-container"
                  }`}
                >
                  <div>
                    <div className="text-base font-extrabold">{lang.nativeName}</div>
                    <div className={`text-xs font-semibold ${active ? "text-secondary-fixed" : "text-on-surface-variant"}`}>
                      {lang.name}
                    </div>
                  </div>
                  {active && <Check className="h-5 w-5 text-secondary-fixed shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* All Other Scheduled Languages (20 Languages) */}
        <div className="space-y-2.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
            {t.moreScreenLanguages}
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
                      ? "border-primary bg-primary text-white shadow-sm"
                      : "border-outline-variant/60 bg-surface-low text-on-surface hover:border-primary/40 hover:bg-surface-container"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold">{lang.nativeName}</div>
                    <div className={`truncate text-[11px] ${active ? "text-secondary-fixed" : "text-on-surface-variant"}`}>
                      {lang.name}
                    </div>
                  </div>
                  {active && <Check className="h-4 w-4 text-secondary-fixed shrink-0 ml-1" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
