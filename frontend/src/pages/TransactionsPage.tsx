import React, { useEffect, useState } from "react";
import { History, Edit3, Check, X } from "lucide-react";
import { mandliApi } from "../api/client";
import { getLanguagePack } from "../i18n/translations";
import type { Transaction } from "../types/mandli";
import { formatDateTime, formatINR, generateUuid, intentLabel } from "../utils/format";

export const TransactionsPage: React.FC<{
  refreshTrigger: number;
  uiLanguage: string;
  onDataChanged: () => void;
}> = ({ refreshTrigger, uiLanguage, onDataChanged }) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [revisingTx, setRevisingTx] = useState<Transaction | null>(null);
  const [newQty, setNewQty] = useState("");
  const [newTotalRupees, setNewTotalRupees] = useState("");
  const [reason, setReason] = useState("Manual ledger correction");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await mandliApi.getTransactions();
    setTransactions(data);
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  const openRevise = (tx: Transaction) => {
    setRevisingTx(tx);
    setNewQty(tx.items[0] ? tx.items[0].quantity : "");
    setNewTotalRupees(String(tx.total_amount_paise / 100));
    setReason("Corrected quantity or amount");
  };

  const submitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisingTx) return;
    setBusy(true);
    try {
      const payload: any = {
        operation_id: generateUuid(),
        reason,
      };
      if (revisingTx.items.length > 0 && newQty.trim()) {
        payload.new_quantity = newQty.trim();
      } else if (newTotalRupees.trim()) {
        payload.new_total_amount_paise = Math.round(parseFloat(newTotalRupees) * 100);
      }
      await mandliApi.reviseTransaction(revisingTx.id, payload);
      setRevisingTx(null);
      await load();
      onDataChanged();
    } finally {
      setBusy(false);
    }
  };

  const filtered = transactions.filter((t) => (filterStatus === "all" ? true : t.status === filterStatus));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">{t.ledgerTitle}</h2>
          <p className="text-xs text-slate-500">{t.ledgerSubtitle}</p>
        </div>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
        >
          <option value="all">All Entries ({transactions.length})</option>
          <option value="committed">Saved Only</option>
          <option value="reversed">Updated / Corrected</option>
        </select>
      </div>

      {revisingTx && (
        <form onSubmit={submitRevision} className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              Update Entry: {intentLabel(revisingTx.type)} ({formatINR(revisingTx.total_amount_paise)})
            </h3>
            <button type="button" onClick={() => setRevisingTx(null)}>
              <X className="h-5 w-5 text-slate-500" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {revisingTx.items.length > 0 ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Quantity ({revisingTx.items[0].unit})
                </label>
                <input
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={newTotalRupees}
                  onChange={(e) => setNewTotalRupees(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                />
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Change</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700"
          >
            <Check className="h-4 w-4" />
            {busy ? "Saving Update..." : "Save Updated Entry"}
          </button>
        </form>
      )}

      <div className="space-y-3">
        {filtered.map((tx) => (
          <div key={tx.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900">{intentLabel(tx.type)}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                      tx.status === "committed"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : tx.status === "reversed"
                          ? "bg-slate-100 text-slate-600 border border-slate-300"
                          : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {tx.status === "committed" ? "Saved" : tx.status === "reversed" ? "Updated" : tx.status}
                  </span>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                    {tx.source_mode === "upi_soundbox"
                      ? "UPI"
                      : tx.source_mode.includes("voice")
                        ? "Voice"
                        : "Ledger"}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  {tx.customer_name && <strong className="mr-2">{tx.customer_name}</strong>}
                  {tx.items.map((it) => `${it.quantity} ${it.unit} ${it.item_name} @ ${formatINR(it.unit_price_paise)}`).join(", ")}
                  {tx.notes && <span className="ml-2 text-slate-500">({tx.notes})</span>}
                </div>
                {tx.raw_utterance && (
                  <div className="text-xs italic text-slate-400">“{tx.raw_utterance}”</div>
                )}
              </div>

              <div className="text-right">
                <div
                  className={`text-base font-extrabold ${
                    tx.status === "reversed" ? "line-through text-slate-400" : "text-slate-900"
                  }`}
                >
                  {formatINR(tx.total_amount_paise)}
                </div>
                <div className="text-xs text-slate-400">{formatDateTime(tx.created_at)}</div>
                {tx.status === "committed" && tx.type !== "reversal" && (
                  <button
                    type="button"
                    onClick={() => openRevise(tx)}
                    className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3 w-3" /> Revise
                  </button>
                )}
              </div>
            </div>

            {tx.revisions.length > 0 && (
              <div className="mt-3 rounded-xl bg-slate-50 p-3 border border-slate-200 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-700">
                  <History className="h-3.5 w-3.5 text-indigo-600" />
                  Previous Corrections ({tx.revisions.length})
                </div>
                {tx.revisions.map((rev) => (
                  <div key={rev.id} className="text-slate-600">
                    Rev #{rev.revision_number}: {formatINR(rev.previous_values.total_amount_paise)} →{" "}
                    <strong>{formatINR(rev.revised_values.total_amount_paise)}</strong> · Reason: {rev.reason}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
