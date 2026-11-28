import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  FileDown,
  Printer,
  AlertTriangle,
  TrendingUp,
  IndianRupee,
  TrendingDown,
  RefreshCw,
  Shield,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { getLanguagePack } from "../i18n/translations";
import type { DailySummary } from "../types/mandli";
import { formatINR } from "../utils/format";

export const ReportsPage: React.FC<{ refreshTrigger: number; uiLanguage: string }> = ({
  refreshTrigger,
  uiLanguage,
}) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [reconcile, setReconcile] = useState<any>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [exported, setExported] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [s, r] = await Promise.all([mandliApi.getDailySummary(), mandliApi.reconcileLedger()]);
      setSummary(s);
      setReconcile(r);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  const handleExport = async () => {
    if (!consentChecked) return;
    setExporting(true);
    try {
      const res = await mandliApi.exportSummary(consentChecked);
      setExported(res);
    } finally {
      setExporting(false);
    }
  };

  const downloadJson = () => {
    if (!exported) return;
    const blob = new Blob([JSON.stringify(exported, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mandli-business-summary-${summary?.date || "report"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center space-y-2">
          <RefreshCw className="h-8 w-8 text-primary animate-spin mx-auto" />
          <div className="text-sm text-on-surface-variant">Preparing your shop report…</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div>
        <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
          {t.reportsTitle}
        </h1>
        <p className="text-sm text-on-surface-variant">{t.reportsSubtitle}</p>
      </div>

      {/* KPI summary strip */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          {[
            { label: t.todaySales, value: summary.total_sales_paise, icon: TrendingUp, color: "text-secondary" },
            { label: "Cash / UPI Sales", value: summary.cash_sales_paise, icon: IndianRupee, color: "text-primary" },
            { label: "Credit Given Today", value: summary.credit_given_paise, icon: TrendingDown, color: "text-udhaar" },
            { label: t.cashCollected, value: summary.cash_collected_paise, icon: CheckCircle2, color: "text-secondary" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-3xl bg-surface-lowest border border-outline-variant/60 p-4 shadow-sm"
            >
              <div className="flex items-center gap-1.5 mb-2">
                <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
                <span className="text-xs font-bold text-on-surface-variant">{kpi.label}</span>
              </div>
              <div className={`text-xl font-display font-extrabold tabular-nums ${kpi.color}`}>
                {formatINR(kpi.value)}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Daily breakdown table */}
        {summary && (
          <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-outline-variant/40 pb-3">
              <h2 className="text-base font-display font-extrabold text-on-surface">
                Daily Financial Summary ({summary.date})
              </h2>
              <button
                type="button"
                onClick={() => void load()}
                className="p-1.5 rounded-xl hover:bg-surface-container text-on-surface-variant"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-outline-variant/40 text-sm">
              {[
                ["Total Sales (Cash + Credit)", summary.total_sales_paise, false],
                ["Cash / UPI Sales", summary.cash_sales_paise, false],
                ["Credit Given Today", summary.credit_given_paise, true],
                ["Cash Collected Today", summary.cash_collected_paise, false],
                ["Purchases Today", summary.total_purchases_paise, false],
                ["Expenses Today", summary.total_expenses_paise, false],
                ["Total Outstanding Customer Udhaar", summary.outstanding_credit_paise, true],
                ["Top Selling Item", summary.best_selling_items?.[0]?.item_name || "—", false, true],
              ].map(([label, value, isDebt, isText]) => (
                <div key={String(label)} className="flex justify-between py-2.5">
                  <span className="text-on-surface-variant">{String(label)}</span>
                  <strong className={`tabular-nums ${isDebt ? "text-udhaar" : "text-on-surface"}`}>
                    {isText ? String(value) : formatINR(Number(value))}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reconciliation + Consent Export */}
        <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-4">
          <h2 className="text-base font-display font-extrabold text-on-surface flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" /> Account Balance Check
          </h2>

          {reconcile && (
            <div
              className={`rounded-2xl border p-4 text-xs space-y-1.5 ${
                reconcile.is_reconciled
                  ? "border-secondary/30 bg-secondary-container/40 text-primary"
                  : "border-udhaar/40 bg-tertiary-fixed/50 text-tertiary"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                {reconcile.is_reconciled ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-secondary" /> All Balances, Stock &amp; Daily Totals Match
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-5 w-5 text-udhaar" /> Discrepancy Detected
                  </>
                )}
              </div>
              <div>
                {reconcile.is_reconciled
                  ? "Customer Udhaar, stock counts, and today's cash totals are completely up to date."
                  : "Please review recent edits or adjustments in your ledger."}
              </div>
            </div>
          )}

          <div className="border-t border-outline-variant/40 pt-4 space-y-3">
            <h3 className="text-sm font-display font-extrabold text-on-surface">
              Download One-Page Business Summary
            </h3>
            <label className="flex items-start gap-2.5 text-xs font-medium text-on-surface-variant cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-outline-variant accent-primary"
              />
              <span>I confirm as the shop owner to export this business activity summary.</span>
            </label>
            <button
              type="button"
              disabled={!consentChecked || exporting}
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary-container disabled:opacity-40 transition-colors"
            >
              <FileDown className="h-4 w-4" />
              {exporting ? "Preparing Summary…" : t.generateSummary}
            </button>
          </div>
        </div>
      </div>

      {/* Printable Formatted Business Summary */}
      {exported && (
        <div className="rounded-3xl border-2 border-primary/25 bg-surface-lowest p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/40 pb-3">
            <div>
              <h2 className="text-lg font-display font-extrabold text-on-surface">
                {exported.shop?.name || "Shop"} — Business Summary
              </h2>
              <p className="text-xs text-on-surface-variant">
                Prepared from your recorded Mandli shop entries.
              </p>
            </div>
            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-low px-3.5 py-2 text-xs font-bold text-on-surface"
              >
                <Printer className="h-4 w-4" /> Print / Save PDF
              </button>
              <button
                type="button"
                onClick={downloadJson}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white"
              >
                <FileDown className="h-4 w-4" /> Download File
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
            <div className="rounded-2xl bg-surface-low p-3.5">
              <div className="text-on-surface-variant">Revenue</div>
              <div className="mt-1 text-sm font-extrabold text-on-surface tabular-nums">
                {formatINR(exported.financial_activity?.total_revenue_paise)}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-low p-3.5">
              <div className="text-on-surface-variant">Purchases</div>
              <div className="mt-1 text-sm font-extrabold text-on-surface tabular-nums">
                {formatINR(exported.financial_activity?.total_purchases_paise)}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-low p-3.5">
              <div className="text-on-surface-variant">Expenses</div>
              <div className="mt-1 text-sm font-extrabold text-on-surface tabular-nums">
                {formatINR(exported.financial_activity?.total_expenses_paise)}
              </div>
            </div>
            <div className="rounded-2xl bg-tertiary-fixed/40 p-3.5">
              <div className="text-tertiary">Credit Outstanding</div>
              <div className="mt-1 text-sm font-extrabold text-udhaar tabular-nums">
                {formatINR(exported.financial_activity?.customer_credit_outstanding_paise)}
              </div>
            </div>
            <div className="rounded-2xl bg-secondary-container/40 p-3.5">
              <div className="text-primary">Repayments Collected</div>
              <div className="mt-1 text-sm font-extrabold text-secondary tabular-nums">
                {formatINR(exported.financial_activity?.repayments_collected_paise)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
