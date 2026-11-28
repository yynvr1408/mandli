import React, { useEffect, useState } from "react";
import { CheckCircle2, FileDown, ShieldAlert, Printer } from "lucide-react";
import { mandliApi } from "../api/client";
import type { DailySummary } from "../types/mandli";
import { formatINR } from "../utils/format";

export const ReportsPage: React.FC<{ refreshTrigger: number }> = ({ refreshTrigger }) => {
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [reconcile, setReconcile] = useState<any>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [exported, setExported] = useState<any>(null);

  useEffect(() => {
    Promise.all([mandliApi.getDailySummary(), mandliApi.reconcileLedger()]).then(([s, r]) => {
      setSummary(s);
      setReconcile(r);
    });
  }, [refreshTrigger]);

  const handleExport = async () => {
    const res = await mandliApi.exportSummary(consentChecked);
    setExported(res);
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Reports, Reconciliation &amp; Summary Export</h2>
        <p className="text-xs text-slate-500">All figures calculated deterministically in integer paise from SQLite records.</p>
      </div>

      {summary && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900">Daily Financial Summary ({summary.date})</h3>
            <div className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <span className="text-slate-600">Total Sales (Cash + Credit)</span>
                <strong>{formatINR(summary.total_sales_paise)}</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600">Cash / UPI Sales</span>
                <strong>{formatINR(summary.cash_sales_paise)}</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600">Credit Given Today</span>
                <strong className="text-amber-700">{formatINR(summary.credit_given_paise)}</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600">Cash Collected Today</span>
                <strong className="text-emerald-700">{formatINR(summary.cash_collected_paise)}</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600">Purchases Today</span>
                <strong>{formatINR(summary.total_purchases_paise)}</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600">Expenses Today</span>
                <strong>{formatINR(summary.total_expenses_paise)}</strong>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600">Total Outstanding Customer Udhaar</span>
                <strong className="text-amber-700">{formatINR(summary.outstanding_credit_paise)}</strong>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-900">Ledger Integrity &amp; Reconciliation</h3>
            {reconcile && (
              <div
                className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                  reconcile.is_reconciled
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="h-5 w-5" />
                  {reconcile.is_reconciled
                    ? "All Balances, Stock Movements & Totals Reconciled"
                    : "Discrepancy Detected"}
                </div>
                <div>Customer balance discrepancies: {reconcile.customer_discrepancies.length}</div>
                <div>Inventory movement discrepancies: {reconcile.inventory_discrepancies.length}</div>
                <div>Transaction line-item discrepancies: {reconcile.transaction_item_discrepancies.length}</div>
                <div>Daily summary reconciliation: {reconcile.summary_check?.matches ? "Exact Match" : "Mismatch"}</div>
              </div>
            )}

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <h4 className="text-sm font-bold text-slate-900">Consent-Gated One-Page Business Summary</h4>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Not a credit score.</strong> Summary reflects recorded ledger activity only and never represents credit bureau eligibility or audited statements.
                </span>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                I give explicit consent as the shop owner to generate this business summary export.
              </label>
              <button
                type="button"
                disabled={!consentChecked}
                onClick={handleExport}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                <FileDown className="h-4 w-4" /> Generate Business Summary
              </button>
            </div>
          </div>
        </div>
      )}

      {exported && (
        <div className="rounded-2xl border-2 border-indigo-200 bg-white p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                Not a credit score
              </span>
              <h3 className="mt-2 text-lg font-extrabold text-slate-900">{exported.shop.name} — Business Summary</h3>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <Printer className="h-4 w-4" /> Print / Save PDF
              </button>
              <button
                type="button"
                onClick={downloadJson}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white"
              >
                <FileDown className="h-4 w-4" /> Download JSON
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500">{exported.disclaimer}</p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Revenue</div>
              <div className="mt-1 text-sm font-extrabold">{formatINR(exported.financial_activity.total_revenue_paise)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Purchases</div>
              <div className="mt-1 text-sm font-extrabold">{formatINR(exported.financial_activity.total_purchases_paise)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Expenses</div>
              <div className="mt-1 text-sm font-extrabold">{formatINR(exported.financial_activity.total_expenses_paise)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Credit Outstanding</div>
              <div className="mt-1 text-sm font-extrabold text-amber-700">
                {formatINR(exported.financial_activity.customer_credit_outstanding_paise)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Repayments Collected</div>
              <div className="mt-1 text-sm font-extrabold text-emerald-700">
                {formatINR(exported.financial_activity.repayments_collected_paise)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
