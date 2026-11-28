import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw, Store, Sparkles, Trash2, Plus, Globe, QrCode, ArrowRight } from "lucide-react";
import { DEFAULT_SHOP_ID, mandliApi } from "../api/client";
import type { DialectAlias, LanguageLocale } from "../types/mandli";

interface Props {
  businessType: string;
  onDataChanged: () => void;
  onConfigChanged: () => void;
}

export const SettingsPage: React.FC<Props> = ({
  businessType,
  onDataChanged,
  onConfigChanged,
}) => {
  const [availableTypes, setAvailableTypes] = useState<any[]>([]);
  const [aliases, setAliases] = useState<DialectAlias[]>([]);
  const [preferredLang, setPreferredLang] = useState<LanguageLocale>("en-IN");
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
      if (shops.shops[0]?.default_language) {
        setPreferredLang(shops.shops[0].default_language as LanguageLocale);
      }
      setAliases(aliasList);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const switchBusinessType = async (newType: string) => {
    await mandliApi.updateShopConfig(DEFAULT_SHOP_ID, newType, preferredLang);
    onConfigChanged();
  };

  const switchDefaultLanguage = async (lang: LanguageLocale) => {
    setPreferredLang(lang);
    await mandliApi.updateShopConfig(DEFAULT_SHOP_ID, businessType, lang);
    onConfigChanged();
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-extrabold text-slate-900">Shop Settings</h2>
          <p className="text-sm text-slate-500">
            Manage your shop type, preferred voice language, custom local words, and sample data.
          </p>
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
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Store className="h-5 w-5 text-indigo-600" />
            Business Category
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

        {/* Preferred Voice Language + UPI Link */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Globe className="h-5 w-5 text-indigo-600" />
              Preferred Shop Language
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { locale: "en-IN" as LanguageLocale, name: "English" },
                { locale: "hi-IN" as LanguageLocale, name: "हिन्दी" },
                { locale: "te-IN" as LanguageLocale, name: "తెలుగు" },
              ].map((lang) => (
                <button
                  key={lang.locale}
                  type="button"
                  onClick={() => void switchDefaultLanguage(lang.locale)}
                  className={`rounded-xl border py-3 text-sm font-extrabold transition-colors ${
                    preferredLang === lang.locale
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {lang.name}
                </button>
              ))}
            </div>
          </div>

          <Link
            to="/payments"
            className="flex items-center justify-between rounded-2xl border border-indigo-200 bg-indigo-50 p-5 hover:bg-indigo-100 transition-colors"
          >
            <div className="flex items-center gap-3">
              <QrCode className="h-6 w-6 text-indigo-600" />
              <div>
                <div className="text-sm font-extrabold text-slate-900">UPI Soundbox &amp; Bank Link</div>
                <div className="text-xs text-slate-600">
                  Configure incoming PhonePe / GPay / Paytm voice announcements
                </div>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 text-indigo-600" />
          </Link>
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
