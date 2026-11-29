import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Mic,
  TrendingUp,
  Wallet,
  CreditCard,
  Receipt,
  AlertTriangle,
  ArrowRight,
  Volume2,
  Globe,
  MapPin,
  BellRing,
  CheckCircle2,
  FileText,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { CustomerReceiptModal } from "../components/CustomerReceiptModal";
import { LoadErrorBanner } from "../components/LoadErrorBanner";
import { ItemCategoryBadge } from "../components/StatusBadges";
import { detectLanguageByGeolocation } from "../i18n/locationLanguage";
import { getLanguagePack, SCHEDULED_LANGUAGES, translateItemLabel } from "../i18n/translations";
import { useDynamicTranslations } from "../hooks/useDynamicTranslations";
import type { DailySummary, Transaction } from "../types/mandli";
import { formatDateTime, formatINR, intentLabel } from "../utils/format";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildHomeIntention } from "../voice/intentionBuilders";
import { preemptAutoVoice, speakSmart } from "../voice/TtsService";

interface Props {
  refreshTrigger: number;
  uiLanguage: string;
  onSelectUiLanguage: (locale: string) => void;
}

export const DashboardPage: React.FC<Props> = ({
  refreshTrigger,
  uiLanguage,
  onSelectUiLanguage,
}) => {
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
  const [allTx, setAllTx] = useState<Transaction[]>([]);
  const [pendingUpiEvents, setPendingUpiEvents] = useState<any[]>([]);
  const [shopName, setShopName] = useState("Mandli Partner Store");
  const [upiId, setUpiId] = useState<string | undefined>(undefined);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [txFilter, setTxFilter] = useState<"all" | "sale" | "credit_sale" | "repayment">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [briefingBanner, setBriefingBanner] = useState<string | null>(null);
  const [hisaabBusy, setHisaabBusy] = useState(false);
  const [locHint, setLocHint] = useState<string | null>(null);

  const handleLocationAutoLang = async () => {
    setLocHint(null);
    try {
      const res = await detectLanguageByGeolocation();
      onSelectUiLanguage(res.locale);
      setLocHint(`${res.regionName} → ${getLanguagePack(res.locale).nativeName}`);
    } catch (err) {
      setLocHint(err instanceof Error ? err.message : "Pick language manually.");
    }
  };

  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const voiceLang = pack.voiceSupported ? pack.locale : pack.voiceLocaleFallback;
  const { publishIntention } = useIntentionGuide();

  const itemNamesToTranslate = useMemo(() => {
    const list: string[] = [];
    summary?.low_stock_items.forEach((it) => list.push(it.name));
    recentTx.forEach((tx) => tx.items.forEach((it) => list.push(it.item_name)));
    return list;
  }, [summary, recentTx]);
  const dynamicMap = useDynamicTranslations(itemNamesToTranslate, uiLanguage);

  const hearHisaab = async () => {
    if (hisaabBusy) return;
    preemptAutoVoice();
    setHisaabBusy(true);
    try {
      const data = await mandliApi.getSpokenBriefing(voiceLang);
      setBriefingBanner(data.briefing_text);
      const res = await speakSmart(data.briefing_text, voiceLang, navigator.onLine);
      if (!res.spoken && res.provider !== "superseded") {
        setLocHint(res.reason || "Showing Hisaab on screen (voice audio unavailable on this browser).");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load spoken Hisaab.");
    } finally {
      setHisaabBusy(false);
    }
  };

  const speakMetric = async (label: string, paise: number) => {
    const res = await speakSmart(`${label}: ${formatINR(paise)}`, voiceLang, navigator.onLine);
    if (!res.spoken) {
      setLocHint(`${label}: ${formatINR(paise)}`);
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, txs, payRes, shopsRes] = await Promise.all([
        mandliApi.getDailySummary(),
        mandliApi.getTransactions(undefined, 100),
        mandliApi.getPaymentsOverview().catch(() => ({ account: null, events: [] })),
        mandliApi.getShops().catch(() => ({ shops: [] })),
      ]);
      setSummary(sum);
      setAllTx(txs);
      setRecentTx(txs.slice(0, 12));
      setPendingUpiEvents((payRes.events || []).filter((e: any) => e.status === "pending_review"));
      if (payRes.account?.upi_id) setUpiId(payRes.account.upi_id);
      if (shopsRes.shops?.length) setShopName(shopsRes.shops[0].name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  useEffect(() => {
    if (!summary) return;
    const { intentionLabel, displayText, spokenText } = buildHomeIntention(
      voiceLang,
      summary,
      uiLanguage
    );
    publishIntention({
      route: "/",
      signature: `${summary.total_sales_paise}-${summary.outstanding_credit_paise}-${summary.low_stock_items.length}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: voiceLang,
    });
  }, [summary, voiceLang, uiLanguage, publishIntention]);

  // Derive real 7-day cash vs udhaar buckets from loaded transactions
  const cashflowDays = useMemo(() => {
    const days: Array<{ key: string; label: string; cashPaise: number; udhaarPaise: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      let label: string;
      try {
        label = d.toLocaleDateString(uiLanguage, { weekday: "short" });
      } catch {
        label = d.toLocaleDateString("en-IN", { weekday: "short" });
      }
      days.push({ key, label, cashPaise: 0, udhaarPaise: 0 });
    }
    const map = new Map(days.map((d) => [d.key, d]));
    for (const tx of allTx) {
      if (tx.status === "reversed" || tx.status === "cancelled") continue;
      const dayKey = (tx.created_at || "").slice(0, 10);
      const bucket = map.get(dayKey);
      if (!bucket) continue;
      if (tx.type === "sale" || tx.type === "repayment") {
        bucket.cashPaise += tx.total_amount_paise;
      } else if (tx.type === "credit_sale") {
        bucket.udhaarPaise += tx.total_amount_paise;
      }
    }
    const maxVal = Math.max(
      100,
      ...days.map((d) => Math.max(d.cashPaise, d.udhaarPaise))
    );
    return { days, maxVal };
  }, [allTx, uiLanguage]);

  const filteredTx = useMemo(() => {
    if (txFilter === "all") return recentTx;
    return recentTx.filter((tx) => tx.type === txFilter);
  }, [recentTx, txFilter]);

  const handleQuickApplyPayment = async (ev: any) => {
    try {
      await mandliApi.applyPaymentEvent(
        ev.id,
        ev.matched_customer_id ? "repayment" : "sale",
        ev.matched_customer_id || undefined
      );
      void load();
    } catch {
      // ignore
    }
  };

  if (loading && !summary) {
    return (
      <div className="py-12 text-center text-sm font-semibold text-on-surface-variant">
        Loading Mandli ledger...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Start-of-App 23-Language Quick Setup Strip */}
      <div className="rounded-2xl border border-outline-variant/60 bg-surface-lowest px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
          <Globe className="h-4 w-4 text-primary shrink-0" />
          <span>{t.languageLabel}</span>
          <button
            type="button"
            onClick={() => void handleLocationAutoLang()}
            className="inline-flex items-center gap-1 rounded-xl bg-surface-container px-2.5 py-1 text-[11px] font-bold text-primary border border-outline-variant/60 hover:bg-surface-high transition-colors"
          >
            <MapPin className="h-3 w-3" /> {t.useLocation}
          </button>
          {locHint && <span className="text-[11px] font-semibold text-secondary">{locHint}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {["en-IN", "te-IN", "hi-IN", "ta-IN", "kn-IN", "bn-IN", "mr-IN", "gu-IN", "ur-IN"].map((loc) => {
            const p = getLanguagePack(loc);
            const active = uiLanguage === loc;
            return (
              <button
                key={loc}
                type="button"
                onClick={() => onSelectUiLanguage(loc)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  active
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-low text-on-surface hover:bg-surface-container"
                }`}
              >
                {p.nativeName}
              </button>
            );
          })}
          <select
            aria-label="Choose App Language"
            value={uiLanguage}
            onChange={(e) => onSelectUiLanguage(e.target.value)}
            className="rounded-lg border border-outline-variant bg-surface-low px-2.5 py-1 text-xs font-bold text-on-surface"
          >
            {SCHEDULED_LANGUAGES.map((l) => (
              <option key={l.locale} value={l.locale}>
                {l.nativeName} ({l.name})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stitch Deep Forest Green Hero Voice CTA */}
      <div className="rounded-3xl bg-gradient-to-br from-primary via-primary to-primary-container p-6 text-white shadow-lg relative overflow-hidden">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between relative z-10">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-secondary-fixed">
              <span className="flex items-end gap-0.5 h-3">
                <span className="w-0.5 h-2 bg-secondary-fixed rounded-full" />
                <span className="w-0.5 h-3 bg-secondary-fixed rounded-full" />
                <span className="w-0.5 h-1.5 bg-secondary-fixed rounded-full" />
                <span className="w-0.5 h-2.5 bg-secondary-fixed rounded-full" />
              </span>
              తెలుగు · हिन्दी · English
            </span>
            <h1 className="text-2xl md:text-3xl font-display font-extrabold tracking-tight">
              {t.heroTitle}
            </h1>
            <p className="text-sm text-secondary-container/90 max-w-xl">{t.heroSubtitle}</p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              to="/simple"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-secondary-fixed px-5 py-3.5 text-sm font-extrabold text-primary shadow-md hover:brightness-95 transition-all"
            >
              <Mic className="h-5 w-5" />
              {t.startCoreFlow}
            </Link>
            <button
              type="button"
              disabled={hisaabBusy}
              onClick={() => void hearHisaab()}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/15 border border-white/25 px-5 py-3.5 text-sm font-extrabold text-white hover:bg-white/25 disabled:opacity-60 transition-colors"
            >
              <Volume2 className="h-4 w-4" />
              {hisaabBusy ? t.thinking : t.hearHisaab}
            </button>
            <Link
              to="/voice"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-surface-lowest px-4 py-3.5 text-sm font-extrabold text-primary shadow-md hover:bg-surface-low transition-colors"
            >
              {t.navVoice}
            </Link>
          </div>
        </div>
      </div>

      {briefingBanner && (
        <div className="rounded-2xl border border-secondary/30 bg-secondary-container/40 px-4 py-3 text-sm font-semibold text-primary flex items-center gap-2.5">
          <Volume2 className="h-4 w-4 text-secondary shrink-0" />
          <span>{briefingBanner}</span>
        </div>
      )}

      <LoadErrorBanner message={error} retryLabel={t.retryAction} onRetry={load} />

      {/* 4 Tap-to-Hear KPI Cards (2x2 on mobile, 4-up on xl desktop) */}
      {summary && (
        <div className="grid grid-cols-2 gap-3.5 md:gap-4 xl:grid-cols-4">
          <div className="rounded-2xl border border-outline-variant/60 bg-surface-lowest p-4 md:p-5 shadow-sm">
            <div className="flex items-start justify-between gap-1 text-xs font-bold text-on-surface-variant">
              <span className="leading-tight pr-1">{t.todaySales}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void speakMetric(t.todaySales, summary.total_sales_paise)}
                  className="text-on-surface-variant hover:text-primary"
                  aria-label="Hear today's sales"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary-container/60 text-primary">
                  <TrendingUp className="h-4 w-4" />
                </span>
              </div>
            </div>
            <div className="mt-2 text-xl md:text-2xl font-display font-extrabold text-primary tabular-nums">
              {formatINR(summary.total_sales_paise)}
            </div>
            <div className="mt-1 text-[11px] md:text-xs text-on-surface-variant">
              {t.cashInLabel}: {formatINR(summary.cash_sales_paise)} · {t.filterUdhaar}: {formatINR(summary.credit_given_paise)}
            </div>
          </div>

          <div className="rounded-2xl border border-outline-variant/60 bg-surface-lowest p-4 md:p-5 shadow-sm">
            <div className="flex items-start justify-between gap-1 text-xs font-bold text-on-surface-variant">
              <span className="leading-tight pr-1">{t.cashCollected}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void speakMetric(t.cashCollected, summary.cash_collected_paise)}
                  className="text-on-surface-variant hover:text-primary"
                  aria-label={t.cashCollected}
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-container text-secondary">
                  <Wallet className="h-4 w-4" />
                </span>
              </div>
            </div>
            <div className="mt-2 text-xl md:text-2xl font-display font-extrabold text-on-surface tabular-nums">
              {formatINR(summary.cash_collected_paise)}
            </div>
            <div className="mt-1 text-[11px] md:text-xs text-on-surface-variant">
              {t.kpiCashSub}
            </div>
          </div>

          <div className="rounded-2xl border border-udhaar/30 bg-tertiary-fixed/40 p-4 md:p-5 shadow-sm">
            <div className="flex items-start justify-between gap-1 text-xs font-bold text-tertiary">
              <span className="leading-tight pr-1">{t.pendingUdhaar}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void speakMetric(t.pendingUdhaar, summary.outstanding_credit_paise)}
                  className="text-tertiary hover:text-primary"
                  aria-label={t.pendingUdhaar}
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-tertiary-fixed text-tertiary-container">
                  <CreditCard className="h-4 w-4" />
                </span>
              </div>
            </div>
            <div className="mt-2 text-xl md:text-2xl font-display font-extrabold text-tertiary-container tabular-nums">
              {formatINR(summary.outstanding_credit_paise)}
            </div>
            <Link
              to="/udhaar"
              className="mt-1 inline-flex items-center gap-1 text-[11px] md:text-xs font-bold text-tertiary hover:underline"
            >
              {t.navUdhaar} <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-2xl border border-outline-variant/60 bg-surface-lowest p-4 md:p-5 shadow-sm">
            <div className="flex items-start justify-between gap-1 text-xs font-bold text-on-surface-variant">
              <span className="leading-tight pr-1">{t.todayExpenses}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void speakMetric(t.todayExpenses, summary.total_expenses_paise)}
                  className="text-on-surface-variant hover:text-primary"
                  aria-label={t.todayExpenses}
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-high text-on-surface">
                  <Receipt className="h-4 w-4" />
                </span>
              </div>
            </div>
            <div className="mt-2 text-xl md:text-2xl font-display font-extrabold text-on-surface tabular-nums">
              {formatINR(summary.total_expenses_paise)}
            </div>
            <div className="mt-1 text-[11px] md:text-xs text-on-surface-variant">
              {t.kpiPurchasesToday}: {formatINR(summary.total_purchases_paise)}
            </div>
          </div>
        </div>
      )}

      {/* Middle Bento Row: Real 7-Day Cashflow Chart + Soundbox / Low Stock Alert */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 7-Day Cashflow Bar Chart derived strictly from ledger transactions */}
        <div className="lg:col-span-7 rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-outline-variant/40">
            <div>
              <h2 className="text-base font-display font-extrabold text-on-surface">
                {t.cashflowTitle}
              </h2>
              <p className="text-xs text-on-surface-variant">{t.cashflowSubtitle}</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 text-primary">
                <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> {t.cashInLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 text-tertiary-container">
                <span className="h-2.5 w-2.5 rounded-sm bg-udhaar" /> {t.udhaarGivenLabel}
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {cashflowDays.days.map((d) => {
              const cashPct = Math.max(d.cashPaise > 0 ? 12 : 4, Math.round((d.cashPaise / cashflowDays.maxVal) * 100));
              const udhaarPct = Math.max(
                d.udhaarPaise > 0 ? 12 : 4,
                Math.round((d.udhaarPaise / cashflowDays.maxVal) * 100)
              );
              return (
                <div key={d.key} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="flex items-end gap-1 w-full justify-center h-32">
                    <div
                      title={`Cash In: ${formatINR(d.cashPaise)}`}
                      style={{ height: `${cashPct}%` }}
                      className="w-3 sm:w-4 rounded-t-md bg-primary transition-all"
                    />
                    <div
                      title={`Udhaar: ${formatINR(d.udhaarPaise)}`}
                      style={{ height: `${udhaarPct}%` }}
                      className="w-3 sm:w-4 rounded-t-md bg-udhaar transition-all"
                    />
                  </div>
                  <span className="text-[11px] font-bold text-on-surface-variant">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Stack: Pending Soundbox Alerts + Low Stock Items */}
        <div className="lg:col-span-5 space-y-5">
          {/* Live Soundbox Reconciler Preview */}
          <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-secondary-container text-primary">
                  <BellRing className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-display font-extrabold text-on-surface">
                  {t.liveUpiFeed}
                </h2>
              </div>
              <Link to="/payments" className="text-xs font-bold text-primary hover:underline">
                {t.navUpi} →
              </Link>
            </div>

            {pendingUpiEvents.length > 0 ? (
              <div className="space-y-2">
                {pendingUpiEvents.slice(0, 2).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-surface-low border border-outline-variant/50 p-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-on-surface truncate">
                        {ev.payer_name} · {ev.provider}
                      </div>
                      <div className="text-[11px] text-secondary font-bold tabular-nums">
                        +{formatINR(ev.amount_paise)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleQuickApplyPayment(ev)}
                      className="rounded-xl bg-primary px-3 py-1.5 text-[11px] font-bold text-white hover:bg-primary-container shrink-0"
                    >
                      {ev.matched_customer_id ? t.appliedToUdhaar : t.recordedSaleStatus}
                    </button>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="flex items-center gap-2 rounded-2xl bg-tertiary-fixed/50 px-3.5 py-2.5 text-xs font-semibold text-tertiary">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{t.offlineLocal}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-2xl bg-surface-low px-3.5 py-2.5 text-xs font-semibold text-on-surface-variant">
                <CheckCircle2 className="h-4 w-4 text-secondary shrink-0" />
                <span>{t.synced}</span>
              </div>
            )}
          </div>

          {/* Low Stock Items Alert */}
          <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-outline-variant/40 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-udhaar" />
                <h2 className="text-sm font-display font-extrabold text-on-surface">
                  {t.lowStockItems} ({summary?.low_stock_items.length ?? 0})
                </h2>
              </div>
              <Link to="/inventory" className="text-xs font-bold text-primary hover:underline">
                {t.navStock} →
              </Link>
            </div>

            <div className="mt-3 divide-y divide-outline-variant/30">
              {summary?.low_stock_items.slice(0, 4).map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2.5 gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ItemCategoryBadge name={item.name} category={item.category} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-on-surface truncate">
                        {translateItemLabel(item.name, uiLanguage, dynamicMap)}
                      </div>
                      <div className="text-[11px] text-on-surface-variant">
                        {item.reorder_level} {item.unit}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-tertiary-fixed px-2.5 py-1 text-[11px] font-extrabold text-tertiary shrink-0 tabular-nums">
                    {item.stock_quantity} {item.unit}
                  </span>
                </div>
              ))}
              {summary && summary.low_stock_items.length === 0 && (
                <p className="py-4 text-center text-xs font-semibold text-on-surface-variant">
                  {t.synced}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Live Ledger Stream with Quick Filter Chips + Digital Bill Receipt */}
      <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/40 pb-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-base font-display font-extrabold text-on-surface">{t.recentTx}</h2>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: "all", label: t.all },
                { key: "sale", label: t.filterSales },
                { key: "credit_sale", label: t.filterUdhaar },
                { key: "repayment", label: t.filterRepaid },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTxFilter(tab.key as any)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    txFilter === tab.key
                      ? "bg-primary text-white"
                      : "bg-surface-low text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <Link to="/transactions" className="text-xs font-bold text-primary hover:underline">
            {t.navLedger} →
          </Link>
        </div>

        <div className="divide-y divide-outline-variant/30">
          {filteredTx.slice(0, 8).map((tx) => (
            <div key={tx.id} className="flex items-center justify-between py-3 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ItemCategoryBadge name={tx.items[0]?.item_name || tx.type} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-on-surface">
                      {intentLabel(tx.type, uiLanguage)}
                    </span>
                    {tx.status === "reversed" && (
                      <span className="rounded-full bg-surface-high px-2 py-0.5 text-[10px] font-bold text-on-surface-variant">
                        {t.updatedStatus}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-on-surface-variant">
                    {tx.customer_name ? `${tx.customer_name} · ` : ""}
                    {tx.items[0]
                      ? `${tx.items[0].quantity} ${tx.items[0].unit} ${translateItemLabel(tx.items[0].item_name, uiLanguage, dynamicMap)} · `
                      : ""}
                    {formatDateTime(tx.created_at)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div
                    className={`text-sm font-extrabold tabular-nums ${
                      tx.type === "credit_sale" ? "text-tertiary-container" : "text-primary"
                    }`}
                  >
                    {formatINR(tx.total_amount_paise)}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-on-surface-variant">
                    {tx.source_mode === "upi_soundbox"
                      ? "UPI"
                      : tx.source_mode.includes("voice")
                        ? t.navVoice
                        : t.navLedger}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptTx(tx)}
                  className="rounded-xl border border-outline-variant/70 bg-surface-low p-2 text-primary hover:bg-surface-container"
                  title={t.digitalBillReceipt}
                  aria-label={t.digitalBillReceipt}
                >
                  <FileText className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
          {filteredTx.length === 0 && (
            <div className="py-6 text-center text-xs text-on-surface-variant">
              {t.noMatchingEntries}
            </div>
          )}
        </div>
      </div>

      <CustomerReceiptModal
        open={Boolean(receiptTx)}
        onClose={() => setReceiptTx(null)}
        shopName={shopName}
        upiId={upiId}
        uiLanguage={uiLanguage}
        transaction={receiptTx}
      />
    </div>
  );
};
