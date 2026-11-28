import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw, Store, Sparkles, Trash2, Plus, Globe, QrCode, ArrowRight, Mic } from "lucide-react";
import { DEFAULT_SHOP_ID, mandliApi } from "../api/client";
import { getLanguagePack, SCHEDULED_LANGUAGES } from "../i18n/translations";
import type { DialectAlias } from "../types/mandli";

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
  const [availableTypes, setAvailableTypes] = useState<any[]>([]);
  const [aliases, setAliases] = useState<DialectAlias[]>([]);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [newAliasPhrase, setNewAliasPhrase] = useState("");
  const [newAliasType, setNewAliasType] = useState<"item" | "customer">("item");
  const [newCanonical, setNewCanonical] = useState("");

  const loadSettings = async () => {
    try {
      const [shops, aliasList] = await Promise.all([
        mandliApi.getShops(),
        mandliApi.getDialectAliases(),
      ]);
      setAvailableTypes(shops.available_business_types);
      setAliases(aliasList);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const switchBusinessType = async (newType: string) => {
    await mandliApi.updateShopConfig(DEFAULT_SHOP_ID, newType, uiLanguage);
    onConfigChanged();
  };

  const switchLanguage = async (lang: string) => {
    onSelectUiLanguage(lang);
    try {
      await mandliApi.updateShopConfig(DEFAULT_SHOP_ID, businessType, lang);
      onConfigChanged();
    } catch {
      // keep local UI preference even if offline
    }
  };

  const resetDemo = async () => {
    setBusy(true);
    setResetMsg(null);
    try {
      await mandliApi.resetDemoData();
      setResetMsg("Demo store restored to its initial 30-day sample data.");
      await loadSettings();
      onDataChanged();
    } finally {
      setBusy(false);
    }
  };

  const addAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAliasPhrase.trim() || !newCanonical.trim()) return;
    await mandliApi.addDialectAlias(newAliasPhrase.trim(), newAliasType, newCanonical.trim());
    setNewAliasPhrase("");
    setNewCanonical("");
    const updated = await mandliApi.getDialectAliases();
    setAliases(updated);
  };

  const removeAlias = async (id: string) => {
    await mandliApi.deleteDialectAlias(id);
    const updated = await mandliApi.getDialectAliases();
    setAliases(updated);
  };

  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const voiceLangs = SCHEDULED_LANGUAGES.filter((l) => l.voiceSupported);
  const uiOnlyLangs = SCHEDULED_LANGUAGES.filter((l) => !l.voiceSupported);

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-extrabold text-slate-900">{t.settingsTitle}</h2>
          <p className="text-sm text-slate-500">{t.settingsSubtitle}</p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={resetDemo}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
        >
          <RotateCcw className="h-4 w-4" />
          {busy ? "Resetting..." : "Reset Sample Data"}
        </button>
      </div>

      {resetMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {resetMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Store Type */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Store className="h-5 w-5 text-indigo-600" />
              Store Profile &amp; Category
            </div>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 border border-indigo-200 truncate max-w-[240px]">
              {shopName}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Choose your shop category so Mandli adapts units and common items automatically.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {availableTypes.map((cfg) => (
              <button
                key={cfg.business_type}
                type="button"
                onClick={() => void switchBusinessType(cfg.business_type)}
                className={`rounded-xl border p-4 text-left transition-all ${
                  businessType === cfg.business_type
                    ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-100"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="text-sm font-extrabold text-slate-900">{cfg.display_name}</div>
                <div className="mt-1 text-xs text-slate-500">
                  Units: {(cfg.units || []).slice(0, 5).join(", ")}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* UPI Soundbox Link */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <QrCode className="h-5 w-5 text-indigo-600" />
              {t.paymentsTitle}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Enter your UPI ID so Mandli speaks incoming PhonePe, Google Pay, or Paytm payments aloud and applies them to Udhaar.
            </p>
          </div>
          <Link
            to="/payments"
            className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-extrabold text-indigo-800 hover:bg-indigo-100"
          >
            <span>Open UPI Soundbox Settings</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* 23-Language User Picker */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-indigo-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              App &amp; Voice Language
            </h3>
            <p className="text-xs text-slate-500">
              Switch your screen into any of India&apos;s 23 languages. Voice speaking operates in Telugu, Hindi, and English.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 uppercase tracking-wider">
            <Mic className="h-3.5 w-3.5" /> Voice + Interface Active
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {voiceLangs.map((lang) => (
              <button
                key={lang.locale}
                type="button"
                onClick={() => void switchLanguage(lang.locale)}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  uiLanguage === lang.locale
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-emerald-200 bg-emerald-50/40 text-slate-900 hover:border-indigo-400"
                }`}
              >
                <div className="text-base font-extrabold">{lang.nativeName}</div>
                <div className={`text-xs ${uiLanguage === lang.locale ? "text-indigo-100" : "text-slate-500"}`}>
                  {lang.name} · Voice Ready
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
            Other Screen Languages
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {uiOnlyLangs.map((lang) => (
              <button
                key={lang.locale}
                type="button"
                dir={lang.direction}
                onClick={() => void switchLanguage(lang.locale)}
                className={`rounded-xl border p-3 text-left transition-all ${
                  uiLanguage === lang.locale
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-slate-200 bg-slate-50 text-slate-900 hover:border-indigo-300"
                }`}
              >
                <div className="truncate text-sm font-extrabold">{lang.nativeName}</div>
                <div className={`truncate text-[11px] ${uiLanguage === lang.locale ? "text-indigo-100" : "text-slate-500"}`}>
                  {lang.name}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Self-Learning Per-Shop Dialect Vocabulary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              My Learned Shop Words ({aliases.length})
            </h3>
            <p className="text-xs text-slate-500">
              Mandli remembers local names and dialects automatically when you correct an item or teach a phrase by voice.
            </p>
          </div>
        </div>

        <form onSubmit={addAlias} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            value={newAliasPhrase}
            onChange={(e) => setNewAliasPhrase(e.target.value)}
            placeholder="Local word (e.g. sanna biyyam)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={newAliasType}
            onChange={(e) => setNewAliasType(e.target.value as "item" | "customer")}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
          >
            <option value="item">Product Name</option>
            <option value="customer">Customer Name</option>
          </select>
          <input
            value={newCanonical}
            onChange={(e) => setNewCanonical(e.target.value)}
            placeholder="Standard name (e.g. Sona Masoori Rice)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Save Word
          </button>
        </form>

        {aliases.length > 0 ? (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {aliases.map((al) => (
              <div key={al.id} className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <span className="font-extrabold text-indigo-700">&ldquo;{al.alias_phrase}&rdquo;</span>
                  <span className="mx-2 text-slate-400">→</span>
                  <span className="font-bold text-slate-900">{al.canonical_value}</span>
                  <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                    {al.target_type} · used {al.usage_count}x
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void removeAlias(al.id)}
                  className="text-rose-600 hover:text-rose-800 p-1"
                  aria-label="Delete learned word"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            No custom words saved yet. Speak &ldquo;Remember sanna biyyam means Sona Masoori Rice&rdquo; or add one above.
          </p>
        )}
      </div>
    </div>
  );
};
