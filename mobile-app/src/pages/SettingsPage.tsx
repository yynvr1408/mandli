import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  RotateCcw,
  Store,
  Trash2,
  Plus,
  Globe,
  Mic,
  QrCode,
  ArrowRight,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { getActiveShopId, mandliApi } from "../api/client";
import { LoadErrorBanner } from "../components/LoadErrorBanner";
import { getLanguagePack, SCHEDULED_LANGUAGES } from "../i18n/translations";
import type { DialectAlias } from "../types/mandli";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildSettingsIntention } from "../voice/intentionBuilders";

interface Props {
  shopName: string;
  businessType: string;
  uiLanguage: string;
  onSelectUiLanguage: (locale: string) => void;
  onDataChanged: () => void;
  onConfigChanged: () => void;
}

export const SettingsPage: React.FC<Props> = ({
  shopName,
  businessType,
  uiLanguage,
  onSelectUiLanguage,
  onDataChanged,
  onConfigChanged,
}) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const voiceLang = pack.voiceSupported ? pack.locale : pack.voiceLocaleFallback;
  const { publishIntention } = useIntentionGuide();

  const [availableTypes, setAvailableTypes] = useState<any[]>([]);
  const [aliases, setAliases] = useState<DialectAlias[]>([]);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [newAliasPhrase, setNewAliasPhrase] = useState("");
  const [newAliasType, setNewAliasType] = useState<"item" | "customer">("item");
  const [newCanonical, setNewCanonical] = useState("");

  const loadSettings = async () => {
    setLoadError(null);
    try {
      const [shops, aliasList] = await Promise.all([
        mandliApi.getShops(),
        mandliApi.getDialectAliases(),
      ]);
      setAvailableTypes(shops.available_business_types);
      setAliases(aliasList);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load store settings.");
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  useEffect(() => {
    const { intentionLabel, displayText, spokenText } = buildSettingsIntention(
      voiceLang,
      shopName,
      uiLanguage
    );
    publishIntention({
      route: "/settings",
      signature: `${businessType}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: voiceLang,
    });
  }, [shopName, businessType, uiLanguage, voiceLang, publishIntention]);

  const switchBusinessType = async (newType: string) => {
    setLoadError(null);
    try {
      await mandliApi.updateShopConfig(getActiveShopId(), newType, uiLanguage);
      onConfigChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not update shop type.");
    }
  };

  const switchLanguage = async (lang: string) => {
    onSelectUiLanguage(lang);
    try {
      await mandliApi.updateShopConfig(getActiveShopId(), businessType, lang);
      onConfigChanged();
    } catch {
      // keep local
    }
  };

  const resetDemo = async () => {
    setBusy(true);
    setResetMsg(null);
    setLoadError(null);
    try {
      await mandliApi.resetDemoData();
      setResetMsg(t.synced);
      await loadSettings();
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not reset demo data.");
    } finally {
      setBusy(false);
    }
  };

  const addAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAliasPhrase.trim() || !newCanonical.trim()) return;
    setLoadError(null);
    try {
      await mandliApi.addDialectAlias(newAliasPhrase.trim(), newAliasType, newCanonical.trim());
      setNewAliasPhrase("");
      setNewCanonical("");
      const updated = await mandliApi.getDialectAliases();
      setAliases(updated);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not save dialect alias.");
    }
  };

  const removeAlias = async (id: string) => {
    setLoadError(null);
    try {
      await mandliApi.deleteDialectAlias(id);
      const updated = await mandliApi.getDialectAliases();
      setAliases(updated);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not delete dialect alias.");
    }
  };

  const voiceLangs = SCHEDULED_LANGUAGES.filter((l) => l.voiceSupported);
  const uiOnlyLangs = SCHEDULED_LANGUAGES.filter((l) => !l.voiceSupported);

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
            {t.settingsTitle}
          </h1>
          <p className="text-sm text-on-surface-variant">{t.settingsSubtitle}</p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void resetDemo()}
          className="inline-flex items-center gap-2 rounded-xl border border-udhaar/40 bg-tertiary-fixed/60 px-4 py-2.5 text-sm font-bold text-tertiary hover:bg-tertiary-fixed disabled:opacity-50 transition-colors"
        >
          <RotateCcw className="h-4 w-4" />
          {busy ? t.thinking : t.resetSampleData}
        </button>
      </div>

      <LoadErrorBanner message={loadError} retryLabel={t.retryAction} onRetry={() => void loadSettings()} />

      {resetMsg && (
        <div className="rounded-2xl border border-secondary/30 bg-secondary-container/40 px-4 py-3 text-sm font-bold text-primary flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-secondary" />
          {resetMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Store Profile — ONLY place shopName appears */}
        <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-display font-extrabold text-on-surface">
              <Store className="h-5 w-5 text-primary" />
              {t.storeProfile}
            </div>
            <span className="rounded-full bg-secondary-container/60 px-3 py-1 text-xs font-bold text-primary border border-secondary/20 truncate max-w-[240px]">
              {shopName}
            </span>
          </div>

          {availableTypes.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {availableTypes.map((cfg) => (
                <button
                  key={cfg.business_type}
                  type="button"
                  onClick={() => void switchBusinessType(cfg.business_type)}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    businessType === cfg.business_type
                      ? "border-primary bg-secondary-container/35 ring-2 ring-primary/15"
                      : "border-outline-variant/70 bg-surface-low hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-on-surface">
                      {cfg.display_name || cfg.business_type}
                    </span>
                    {businessType === cfg.business_type && (
                      <CheckCircle2 className="h-4 w-4 text-secondary shrink-0" />
                    )}
                  </div>
                  <div className="mt-1 text-xs text-on-surface-variant">
                    {(cfg.units || []).slice(0, 5).join(", ")}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* UPI Sound Outbox Shortcut */}
        <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-base font-display font-extrabold text-on-surface">
              <QrCode className="h-5 w-5 text-primary" />
              {t.paymentsTitle}
            </div>
            <p className="mt-1.5 text-xs text-on-surface-variant leading-relaxed">
              {t.paymentsSubtitle}
            </p>
          </div>
          <Link
            to="/payments"
            className="flex items-center justify-between rounded-2xl border border-primary/25 bg-surface-container px-4 py-3.5 text-sm font-extrabold text-primary hover:bg-surface-high transition-colors"
          >
            <span>{t.navUpi}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* 23-Language Picker */}
      <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-base font-display font-extrabold text-on-surface">
              {t.appVoiceLanguage} (23)
            </h2>
            <p className="text-xs text-on-surface-variant">{t.screenOnlyBanner}</p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-secondary uppercase tracking-wider">
            <Mic className="h-3.5 w-3.5" /> {t.voiceAndScreenReady}
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {voiceLangs.map((lang) => (
              <button
                key={lang.locale}
                type="button"
                onClick={() => void switchLanguage(lang.locale)}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  uiLanguage === lang.locale
                    ? "border-primary bg-primary text-white shadow-sm"
                    : "border-secondary/25 bg-secondary-container/25 text-on-surface hover:border-primary"
                }`}
              >
                <div className="text-base font-extrabold">{lang.nativeName}</div>
                <div
                  className={`text-xs ${
                    uiLanguage === lang.locale ? "text-secondary-fixed" : "text-on-surface-variant"
                  }`}
                >
                  {lang.name}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-extrabold text-on-surface-variant uppercase tracking-wider">
            {t.moreScreenLanguages}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {uiOnlyLangs.map((lang) => (
              <button
                key={lang.locale}
                type="button"
                dir={lang.direction}
                onClick={() => void switchLanguage(lang.locale)}
                className={`rounded-2xl border p-3 text-left transition-all ${
                  uiLanguage === lang.locale
                    ? "border-primary bg-primary text-white shadow-sm"
                    : "border-outline-variant/60 bg-surface-low text-on-surface hover:border-primary/50"
                }`}
              >
                <div className="truncate text-sm font-extrabold">{lang.nativeName}</div>
                <div
                  className={`truncate text-[11px] ${
                    uiLanguage === lang.locale ? "text-secondary-fixed" : "text-on-surface-variant"
                  }`}
                >
                  {lang.name}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Self-Learning Per-Shop Dialect Vocabulary */}
      <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          <h2 className="text-base font-display font-extrabold text-on-surface">
            {t.learnedWordsTitle} ({aliases.length})
          </h2>
        </div>

        <form onSubmit={addAlias} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            value={newAliasPhrase}
            onChange={(e) => setNewAliasPhrase(e.target.value)}
            placeholder="sanna biyyam..."
            className="rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm text-on-surface"
          />
          <select
            value={newAliasType}
            onChange={(e) => setNewAliasType(e.target.value as "item" | "customer")}
            className="rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm font-bold text-on-surface"
          >
            <option value="item">{t.productLabel}</option>
            <option value="customer">{t.customerLabel}</option>
          </select>
          <input
            value={newCanonical}
            onChange={(e) => setNewCanonical(e.target.value)}
            placeholder="Sona Masoori Rice..."
            className="rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm text-on-surface"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary-container transition-colors"
          >
            <Plus className="h-4 w-4" /> {t.save}
          </button>
        </form>

        {aliases.length > 0 && (
          <div className="divide-y divide-outline-variant/40 rounded-2xl border border-outline-variant/60 overflow-hidden">
            {aliases.map((al) => (
              <div key={al.id} className="flex items-center justify-between px-4 py-3 text-xs bg-surface-low">
                <div>
                  <span className="font-extrabold text-primary">&ldquo;{al.alias_phrase}&rdquo;</span>
                  <span className="mx-2 text-on-surface-variant">→</span>
                  <span className="font-bold text-on-surface">{al.canonical_value}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void removeAlias(al.id)}
                  className="text-udhaar hover:text-tertiary p-1 rounded-full hover:bg-tertiary-fixed/40"
                  aria-label={t.cancel}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
