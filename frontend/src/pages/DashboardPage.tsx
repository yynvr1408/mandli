import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Mic,
  TrendingUp,
  Wallet,
  CreditCard,
  Receipt,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Volume2,
} from "lucide-react";
import { mandliApi } from "../api/client";
import type { DailySummary, Transaction } from "../types/mandli";
import { formatDateTime, formatINR, intentLabel } from "../utils/format";
import { SimulatedBadge } from "../components/StatusBadges";
import { speakSmart } from "../voice/TtsService";

export const DashboardPage: React.FC<{ refreshTrigger: number }> = ({ refreshTrigger }) => {
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [briefingBanner, setBriefingBanner] = useState<string | null>(null);

  const hearHisaab = async () => {
    try {
      const data = await mandliApi.getSpokenBriefing("en-IN");
      setBriefingBanner(data.briefing_text);
      await speakSmart(data.briefing_text, "en-IN", navigator.onLine);
    } catch {
      // ignore
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, txs] = await Promise.all([
        mandliApi.getDailySummary(),
        mandliApi.getTransactions(undefined, 8),
      ]);
      setSummary(sum);
      setRecentTx(txs);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  if (loading && !summary) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading Mandli ledger...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Hero Voice CTA */}
      <div className="rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              Speak in Telugu · हिन्दी · English · Code-Switch
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight">
              Manage your shop ledger by voice
            </h2>
            <p className="mt-1 text-sm text-indigo-100 max-w-xl">
              Record sales, stock purchases, customer udhaar, repayments, and business queries without forms. Every financial action reads back and asks your confirmation first.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={hearHisaab}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-5 py-4 text-sm font-extrabold text-slate-950 shadow-md hover:bg-emerald-300"
            >
              <Volume2 className="h-5 w-5" />
              Hear Hisaab
            </button>
            <Link
              to="/simple"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/15 border border-white/25 px-5 py-4 text-sm font-extrabold text-white hover:bg-white/25"
            >
              Simple Counter
            </Link>
            <Link
              to="/voice"
              className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-white px-6 py-4 text-base font-extrabold text-indigo-700 shadow-md hover:bg-indigo-50"
            >
              <Mic className="h-6 w-6" />
              Open Voice Assistant
            </Link>
          </div>
        </div>
      </div>

      {briefingBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950 flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <span>{briefingBanner}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={load} className="inline-flex items-center gap-1 font-bold underline">
            <RefreshCw className="h-4 w-4" /> Retry
          </button>
        </div>
      )}

      {/* KPI Cards */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Today&apos;s Total Sales</span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">
              {formatINR(summary.total_sales_paise)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Cash/UPI: {formatINR(summary.cash_sales_paise)} · Credit: {formatINR(summary.credit_given_paise)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Cash Collected Today</span>
              <Wallet className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">
              {formatINR(summary.cash_collected_paise)}
            </div>
            <div className="mt-1 text-xs text-slate-500">Cash sales + Udhaar repayments</div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Outstanding Customer Udhaar</span>
              <CreditCard className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-amber-700">
              {formatINR(summary.outstanding_credit_paise)}
            </div>
            <Link to="/udhaar" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
              View ranked balances <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Today&apos;s Expenses</span>
              <Receipt className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">
              {formatINR(summary.total_expenses_paise)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Purchases today: {formatINR(summary.total_purchases_paise)}
            </div>
          </div>
        </div>
      )}

      {/* Low Stock + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <h3 className="text-base font-bold text-slate-900">
                Low-Stock Items ({summary?.low_stock_items.length ?? 0})
              </h3>
            </div>
            <Link to="/inventory" className="text-xs font-semibold text-indigo-600 hover:underline">
              Manage Stock →
            </Link>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {summary?.low_stock_items.slice(0, 6).map((item) => (
              <div key={item.id} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    {item.name}
                    {item.is_simulated && <SimulatedBadge />}
                  </div>
                  <div className="text-xs text-slate-500">
                    Reorder level: {item.reorder_level} {item.unit}
                  </div>
                </div>
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 border border-rose-200">
                  {item.stock_quantity} {item.unit} left
                </span>
              </div>
            ))}
            {summary && summary.low_stock_items.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-500">All items are well stocked.</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Recent Transactions</h3>
            <Link to="/transactions" className="text-xs font-semibold text-indigo-600 hover:underline">
              Full Ledger →
            </Link>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {recentTx.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between py-2.5 gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900">{intentLabel(tx.type)}</span>
                    {tx.is_simulated && <SimulatedBadge />}
                    {tx.status === "reversed" && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        Reversed
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {tx.customer_name ? `${tx.customer_name} · ` : ""}
                    {tx.items[0] ? `${tx.items[0].quantity} ${tx.items[0].unit} ${tx.items[0].item_name} · ` : ""}
                    {formatDateTime(tx.created_at)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-extrabold text-slate-900">{formatINR(tx.total_amount_paise)}</div>
                  <div className="text-[11px] uppercase text-slate-400">{tx.source_mode}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
