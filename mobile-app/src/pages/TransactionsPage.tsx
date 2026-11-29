import React, { useEffect, useMemo, useState } from "react";
import {
  History,
  Edit3,
  Check,
  X,
  Receipt,
  ChevronRight,
  Filter,
  ArrowUpRight,
  ArrowDownLeft,
  TrendingDown,
  RefreshCw,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { CustomerReceiptModal } from "../components/CustomerReceiptModal";
import { LoadErrorBanner } from "../components/LoadErrorBanner";
import { ItemCategoryBadge } from "../components/StatusBadges";
import { useDynamicTranslations } from "../hooks/useDynamicTranslations";
import { getLanguagePack, translateItemLabel } from "../i18n/translations";
import type { Transaction } from "../types/mandli";
import { formatDateTime, formatINR, generateUuid, intentLabel } from "../utils/format";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildLedgerIntention } from "../voice/intentionBuilders";

function intentIcon(type: string) {
  if (type === "sale" || type === "repayment") {
    return <ArrowUpRight className="h-4 w-4 text-secondary" />;
  }
  if (type === "credit_sale") {
    return <TrendingDown className="h-4 w-4 text-udhaar" />;
  }
  return <ArrowDownLeft className="h-4 w-4 text-on-surface-variant" />;
}

export const TransactionsPage: React.FC<{
  refreshTrigger: number;
  uiLanguage: string;
  onDataChanged: () => void;
}> = ({ refreshTrigger, uiLanguage, onDataChanged }) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const voiceLang = pack.voiceSupported ? pack.locale : pack.voiceLocaleFallback;
  const { publishIntention } = useIntentionGuide();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [revisingTx, setRevisingTx] = useState<Transaction | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [shopName, setShopName] = useState("Mandli Partner Store");
  const [upiId, setUpiId] = useState<string | undefined>(undefined);
  const [newQty, setNewQty] = useState("");
  const [newTotalRupees, setNewTotalRupees] = useState("");
  const [reason, setReason] = useState("Manual ledger correction");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    setLoadError(null);
    try {
      const [data, shopsRes, payRes] = await Promise.all([
        mandliApi.getTransactions(),
        mandliApi.getShops().catch(() => ({ shops: [] })),
        mandliApi.getPaymentsOverview().catch(() => ({ account: null })),
      ]);
      setTransactions(data);
      setLoaded(true);
      if (shopsRes.shops?.length) setShopName(shopsRes.shops[0].name);
      if (payRes.account?.upi_id) setUpiId(payRes.account.upi_id);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load ledger transactions.");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  useEffect(() => {
    if (!loaded) return;
    const { intentionLabel, displayText, spokenText } = buildLedgerIntention(
      voiceLang,
      transactions,
      uiLanguage
    );
    publishIntention({
      route: "/transactions",
      signature: `${transactions.length}-${transactions[0]?.id || ""}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: voiceLang,
    });
  }, [loaded, transactions, voiceLang, uiLanguage, publishIntention]);

  const itemNames = useMemo(
    () => transactions.flatMap((tx) => tx.items.map((it) => it.item_name)),
    [transactions]
  );
  const dynamicMap = useDynamicTranslations(itemNames, uiLanguage);

  const openRevise = (tx: Transaction) => {
    setRevisingTx(tx);
    setSelectedTx(tx);
    setNewQty(tx.items[0] ? String(tx.items[0].quantity) : "");
    setNewTotalRupees(String(tx.total_amount_paise / 100));
    setReason("Corrected quantity or amount");
  };

  const submitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisingTx) return;
    setBusy(true);
    try {
      const payload: any = { operation_id: generateUuid(), reason };
      if (revisingTx.items.length > 0 && newQty.trim()) {
        payload.new_quantity = newQty.trim();
      } else if (newTotalRupees.trim()) {
        payload.new_total_amount_paise = Math.round(parseFloat(newTotalRupees) * 100);
      }
      await mandliApi.reviseTransaction(revisingTx.id, payload);
      setRevisingTx(null);
      await load();
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not revise transaction.");
    } finally {
      setBusy(false);
    }
  };

  const visible = transactions.filter((tx) => {
    if (filterStatus !== "all" && tx.status !== filterStatus) return false;
    if (filterType !== "all" && tx.type !== filterType) return false;
    return true;
  });

  const activeTxs = transactions.filter((tx) => tx.status === "committed");
  const totals = {
    sales: activeTxs
      .filter((tx) => tx.type === "sale")
      .reduce((s, tx) => s + tx.total_amount_paise, 0),
    udhaar: activeTxs
      .filter((tx) => tx.type === "credit_sale")
      .reduce((s, tx) => s + tx.total_amount_paise, 0),
    repaid: activeTxs
      .filter((tx) => tx.type === "repayment")
      .reduce((s, tx) => s + tx.total_amount_paise, 0),
  };

  const typeFilters = [
    { key: "all", label: t.all },
    { key: "sale", label: t.filterSales },
    { key: "credit_sale", label: t.filterUdhaar },
    { key: "repayment", label: t.filterRepaid },
    { key: "expense", label: t.filterExpenses },
    { key: "purchase", label: t.filterPurchases },
  ];

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
            {t.ledgerTitle}
          </h1>
          <p className="text-sm text-on-surface-variant">{t.ledgerSubtitle}</p>
        </div>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-xl border border-outline-variant bg-surface-lowest px-3 py-2 text-xs font-bold text-on-surface shadow-sm"
        >
          <option value="all">
            {t.all} ({transactions.length})
          </option>
          <option value="committed">{t.savedStatus}</option>
          <option value="reversed">{t.updatedStatus}</option>
        </select>
      </div>

      <LoadErrorBanner message={loadError} retryLabel={t.retryAction} onRetry={() => void load()} />

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/60 p-3.5 text-center shadow-sm">
          <div className="text-base md:text-lg font-display font-extrabold tabular-nums text-secondary">
            {formatINR(totals.sales)}
          </div>
          <div className="text-xs font-semibold text-on-surface-variant mt-0.5">{t.filterSales}</div>
        </div>
        <div className="rounded-2xl bg-tertiary-fixed/40 border border-udhaar/25 p-3.5 text-center shadow-sm">
          <div className="text-base md:text-lg font-display font-extrabold tabular-nums text-udhaar">
            {formatINR(totals.udhaar)}
          </div>
          <div className="text-xs font-semibold text-tertiary mt-0.5">{t.filterUdhaar}</div>
        </div>
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/60 p-3.5 text-center shadow-sm">
          <div className="text-base md:text-lg font-display font-extrabold tabular-nums text-primary">
            {formatINR(totals.repaid)}
          </div>
          <div className="text-xs font-semibold text-on-surface-variant mt-0.5">{t.filterRepaid}</div>
        </div>
      </div>

      <div className="flex gap-5 items-start">
        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="h-4 w-4 text-on-surface-variant shrink-0" />
            {typeFilters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilterType(f.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                  filterType === f.key
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-lowest border border-outline-variant/70 text-on-surface-variant hover:border-primary/50"
                }`}
              >
                {f.label}
              </button>
            ))}
            <span className="ml-auto text-xs font-semibold text-on-surface-variant tabular-nums">
              {visible.length}
            </span>
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-xl p-1.5 hover:bg-surface-container text-on-surface-variant"
              aria-label={t.refresh}
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest overflow-hidden shadow-sm">
            {visible.length === 0 ? (
              <div className="py-12 text-center text-sm text-on-surface-variant">
                {loadError ? t.offlineLocal : t.noMatchingEntries}
              </div>
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {visible.map((tx) => {
                  const isCredit = tx.type === "credit_sale";
                  const isReversed = tx.status === "reversed";
                  const isSelected = selectedTx?.id === tx.id;
                  const firstItemName = tx.items[0]?.item_name || tx.type;
                  return (
                    <div
                      key={tx.id}
                      onClick={() => setSelectedTx(isSelected ? null : tx)}
                      className={`p-3.5 cursor-pointer transition-colors ${
                        isSelected ? "bg-secondary-container/25" : "hover:bg-surface-low"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="shrink-0">
                          {tx.items[0] ? (
                            <ItemCategoryBadge name={firstItemName} size="sm" />
                          ) : (
                            <div
                              className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                                isCredit ? "bg-tertiary-fixed" : "bg-secondary-container/60"
                              }`}
                            >
                              {intentIcon(tx.type)}
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-on-surface truncate">
                              {tx.customer_name || intentLabel(tx.type, uiLanguage)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                tx.status === "committed"
                                  ? "bg-secondary-container/70 text-primary"
                                  : isReversed
                                    ? "bg-surface-high text-on-surface-variant"
                                    : "bg-tertiary-fixed text-tertiary"
                              }`}
                            >
                              {tx.status === "committed"
                                ? t.savedStatus
                                : isReversed
                                  ? t.updatedStatus
                                  : tx.status}
                            </span>
                            <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                              {tx.source_mode === "upi_soundbox"
                                ? "UPI"
                                : tx.source_mode.includes("voice")
                                  ? t.navVoice
                                  : t.navLedger}
                            </span>
                          </div>
                          <div className="text-xs text-on-surface-variant mt-0.5 truncate">
                            {tx.items.length > 0
                              ? tx.items
                                  .map(
                                    (it) =>
                                      `${it.quantity} ${it.unit} ${translateItemLabel(
                                        it.item_name,
                                        uiLanguage,
                                        dynamicMap
                                      )}`
                                  )
                                  .join(", ")
                              : tx.notes || intentLabel(tx.type, uiLanguage)}
                            {" · "}
                            {formatDateTime(tx.created_at)}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-display font-extrabold tabular-nums ${
                              isReversed
                                ? "line-through text-on-surface-variant"
                                : isCredit
                                  ? "text-udhaar"
                                  : "text-secondary"
                            }`}
                          >
                            {formatINR(tx.total_amount_paise)}
                          </div>
                          <div className="text-[11px] text-on-surface-variant">
                            {intentLabel(tx.type, uiLanguage)}
                          </div>
                        </div>

                        <ChevronRight
                          className={`h-4 w-4 text-on-surface-variant transition-transform shrink-0 ${
                            isSelected ? "rotate-90 text-primary" : ""
                          }`}
                        />
                      </div>

                      {tx.revisions.length > 0 && (
                        <div className="mt-2 ml-11 rounded-xl bg-surface-low border border-outline-variant/50 px-3 py-1.5 text-[11px] text-on-surface-variant flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span>
                            {t.updatedStatus} ({tx.revisions.length}x):{" "}
                            {formatINR(tx.revisions[tx.revisions.length - 1].previous_values?.total_amount_paise)}{" "}
                            →{" "}
                            <strong className="text-on-surface">
                              {formatINR(tx.revisions[tx.revisions.length - 1].revised_values?.total_amount_paise)}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Audit Panel (desktop) */}
        {selectedTx && (
          <div className="hidden md:block w-80 shrink-0">
            <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 space-y-4 shadow-sm sticky top-24">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-display font-extrabold text-on-surface flex items-center gap-1.5">
                  <History className="h-4 w-4 text-primary" /> {t.entryDetails}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  className="p-1 rounded-full hover:bg-surface-container"
                  aria-label={t.close}
                >
                  <X className="h-4 w-4 text-on-surface-variant" />
                </button>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">{t.amountLabel}</span>
                  <span className="font-display font-extrabold text-on-surface tabular-nums">
                    {formatINR(selectedTx.total_amount_paise)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">{t.navLedger}</span>
                  <span className="font-bold text-on-surface">
                    {intentLabel(selectedTx.type, uiLanguage)}
                  </span>
                </div>
                {selectedTx.customer_name && (
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">{t.customerLabel}</span>
                    <span className="font-bold text-on-surface">{selectedTx.customer_name}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">{t.recentTx}</span>
                  <span className="text-xs font-medium text-on-surface">
                    {formatDateTime(selectedTx.created_at)}
                  </span>
                </div>
                {selectedTx.items.length > 0 && (
                  <div className="rounded-2xl bg-surface-low p-3 space-y-1.5 border border-outline-variant/40">
                    {selectedTx.items.map((it) => (
                      <div key={it.id} className="flex justify-between items-center text-xs gap-2">
                        <span className="font-semibold text-on-surface truncate">
                          {translateItemLabel(it.item_name, uiLanguage, dynamicMap)}
                        </span>
                        <span className="tabular-nums text-on-surface-variant shrink-0">
                          {it.quantity} {it.unit} · {formatINR(it.total_amount_paise)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {selectedTx.raw_utterance && (
                  <div className="rounded-xl bg-surface-container/60 p-2.5 text-xs italic text-on-surface-variant">
                    “{selectedTx.raw_utterance}”
                  </div>
                )}
                {selectedTx.notes && (
                  <div className="text-xs text-on-surface-variant border-t border-outline-variant/40 pt-2">
                    {t.notesLabel}: {selectedTx.notes}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant/40">
                <button
                  type="button"
                  onClick={() => setReceiptTx(selectedTx)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-sm font-bold text-primary hover:bg-surface-high transition-colors"
                >
                  <Receipt className="h-4 w-4" /> {t.digitalBillReceipt}
                </button>
                {selectedTx.status === "committed" && selectedTx.type !== "reversal" && (
                  <button
                    type="button"
                    onClick={() => openRevise(selectedTx)}
                    className="flex items-center justify-center gap-2 rounded-xl bg-primary text-white px-3 py-2.5 text-sm font-bold hover:bg-primary-container transition-colors"
                  >
                    <Edit3 className="h-4 w-4" /> {t.reviseEntry}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mobile action strip */}
      {selectedTx && (
        <div className="md:hidden flex gap-2 sticky bottom-20 z-20 rounded-2xl border border-outline-variant bg-surface-lowest p-2.5 shadow-lg">
          <button
            type="button"
            onClick={() => setReceiptTx(selectedTx)}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-sm font-bold text-primary"
          >
            <Receipt className="h-4 w-4" /> {t.openReceipt}
          </button>
          {selectedTx.status === "committed" && selectedTx.type !== "reversal" && (
            <button
              type="button"
              onClick={() => openRevise(selectedTx)}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-primary text-white px-3 py-2.5 text-sm font-bold"
            >
              <Edit3 className="h-4 w-4" /> {t.reviseEntry}
            </button>
          )}
        </div>
      )}

      {/* Revision Modal */}
      {revisingTx && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4 bg-primary-deep/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-3xl bg-surface-lowest border border-outline-variant p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-extrabold text-on-surface flex items-center gap-2">
                <Edit3 className="h-5 w-5 text-primary" /> {t.reviseEntry}
              </h3>
              <button
                type="button"
                onClick={() => setRevisingTx(null)}
                className="p-1.5 rounded-full hover:bg-surface-container"
                aria-label={t.close}
              >
                <X className="h-4 w-4 text-on-surface-variant" />
              </button>
            </div>
            <form onSubmit={submitRevision} className="space-y-3">
              {revisingTx.items.length > 0 ? (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant">
                    {t.qtyUnitLabel} ({revisingTx.items[0].unit})
                  </label>
                  <input
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm font-bold text-on-surface"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant">{t.amountLabel} (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newTotalRupees}
                    onChange={(e) => setNewTotalRupees(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm font-bold text-on-surface"
                  />
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant">{t.notesLabel}</label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                  className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm text-on-surface"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRevisingTx(null)}
                  className="flex-1 rounded-xl border border-outline-variant px-3 py-2.5 text-sm font-bold text-on-surface-variant"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  {busy ? t.thinking : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {receiptTx && (
        <CustomerReceiptModal
          open={true}
          shopName={shopName}
          upiId={upiId}
          transaction={receiptTx}
          uiLanguage={uiLanguage}
          onClose={() => setReceiptTx(null)}
        />
      )}
    </div>
  );
};
