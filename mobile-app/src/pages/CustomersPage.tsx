import React, { useEffect, useState } from "react";
import {
  UserPlus,
  Phone,
  ChevronRight,
  X,
  Receipt,
  IndianRupee,
  Users,
  TrendingDown,
  RefreshCw,
  Search,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { CustomerReceiptModal } from "../components/CustomerReceiptModal";
import { LoadErrorBanner } from "../components/LoadErrorBanner";
import { getLanguagePack } from "../i18n/translations";
import type { CustomerBalance, Transaction } from "../types/mandli";
import { formatDateTime, formatINR, intentLabel } from "../utils/format";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildCustomersIntention } from "../voice/intentionBuilders";

export const CustomersPage: React.FC<{
  refreshTrigger: number;
  uiLanguage: string;
  onDataChanged: () => void;
}> = ({ refreshTrigger, uiLanguage, onDataChanged }) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const voiceLang = pack.voiceSupported ? pack.locale : pack.voiceLocaleFallback;
  const { publishIntention } = useIntentionGuide();

  const [customers, setCustomers] = useState<CustomerBalance[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<CustomerBalance | null>(null);
  const [history, setHistory] = useState<Transaction[]>([]);
  const [receiptTarget, setReceiptTarget] = useState<{
    tx?: Transaction | null;
    customer?: CustomerBalance | null;
  } | null>(null);
  const [shopName, setShopName] = useState("Mandli Partner Store");
  const [upiId, setUpiId] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    setLoadError(null);
    try {
      const [data, shopsRes, payRes] = await Promise.all([
        mandliApi.getCustomers(),
        mandliApi.getShops().catch(() => ({ shops: [] })),
        mandliApi.getPaymentsOverview().catch(() => ({ account: null })),
      ]);
      setCustomers(data);
      setLoaded(true);
      if (shopsRes.shops?.length) setShopName(shopsRes.shops[0].name);
      if (payRes.account?.upi_id) setUpiId(payRes.account.upi_id);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load customers.");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  useEffect(() => {
    if (!loaded) return;
    const { intentionLabel, displayText, spokenText } = buildCustomersIntention(
      voiceLang,
      customers,
      uiLanguage
    );
    const totalOwed = customers.reduce((s, c) => s + Math.max(0, c.outstanding_paise), 0);
    publishIntention({
      route: "/customers",
      signature: `${customers.length}-${totalOwed}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: voiceLang,
    });
  }, [loaded, customers, voiceLang, uiLanguage, publishIntention]);

  const selectCustomer = async (c: CustomerBalance) => {
    if (selected?.id === c.id) {
      setSelected(null);
      return;
    }
    setSelected(c);
    setLoadError(null);
    try {
      const txs = await mandliApi.getCustomerTransactions(c.id);
      setHistory(txs);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load customer history.");
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAddBusy(true);
    setLoadError(null);
    try {
      await mandliApi.createCustomer(newName.trim(), newPhone.trim() || undefined);
      setNewName("");
      setNewPhone("");
      setShowAddForm(false);
      await load();
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not add customer.");
    } finally {
      setAddBusy(false);
    }
  };

  const visible = customers.filter(
    (c) =>
      !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone && c.phone.includes(search))
  );

  const totalCustomers = customers.length;
  const withDebt = customers.filter((c) => c.outstanding_paise > 0).length;
  const totalDebt = customers.reduce((s, c) => s + Math.max(0, c.outstanding_paise), 0);

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
            {t.customersTitle} ({customers.length})
          </h1>
          <p className="text-sm text-on-surface-variant">{t.customersSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary-container transition-colors"
        >
          <UserPlus className="h-4 w-4" /> {t.addCustomer}
        </button>
      </div>

      <LoadErrorBanner message={loadError} retryLabel={t.retryAction} onRetry={() => void load()} />

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/60 p-3.5 text-center shadow-sm">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <Users className="h-4 w-4 text-primary" />
            <div className="text-xl md:text-2xl font-display font-extrabold text-on-surface tabular-nums">
              {totalCustomers}
            </div>
          </div>
          <div className="text-xs font-semibold text-on-surface-variant">{t.totalCustomers}</div>
        </div>
        <div className="rounded-2xl bg-tertiary-fixed/40 border border-udhaar/25 p-3.5 text-center shadow-sm">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <TrendingDown className="h-4 w-4 text-udhaar" />
            <div className="text-xl md:text-2xl font-display font-extrabold text-tertiary tabular-nums">
              {withDebt}
            </div>
          </div>
          <div className="text-xs font-semibold text-tertiary">{t.withUdhaar}</div>
        </div>
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/60 p-3.5 text-center shadow-sm">
          <div className="text-base md:text-xl font-display font-extrabold text-udhaar tabular-nums">
            {formatINR(totalDebt)}
          </div>
          <div className="text-xs font-semibold text-on-surface-variant mt-0.5">{t.totalOwed}</div>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-3xl border border-primary/25 bg-secondary-container/25 p-4 space-y-3 shadow-sm"
        >
          <div className="text-sm font-display font-extrabold text-primary">{t.addCustomer}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={`${t.customerLabel} *`}
              className="rounded-xl border border-outline-variant bg-surface-lowest px-3 py-2.5 text-sm text-on-surface"
              required
            />
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-on-surface-variant" />
              <input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+91"
                className="w-full rounded-xl border border-outline-variant bg-surface-lowest pl-9 pr-3 py-2.5 text-sm text-on-surface"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="flex-1 rounded-xl border border-outline-variant bg-surface-lowest px-3 py-2 text-sm font-bold text-on-surface-variant"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={addBusy}
              className="flex-1 rounded-xl bg-primary px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              {addBusy ? t.thinking : t.save}
            </button>
          </div>
        </form>
      )}

      {/* Search */}
      <div className="flex items-center gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-on-surface-variant" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-xl border border-outline-variant bg-surface-lowest pl-10 pr-3 py-2.5 text-sm text-on-surface placeholder-on-surface-variant"
          />
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="p-2.5 rounded-xl border border-outline-variant bg-surface-lowest hover:bg-surface-container text-on-surface-variant"
          aria-label={t.refresh}
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-5 items-start">
        <div className="w-full lg:flex-1 min-w-0">
          {visible.length === 0 ? (
            <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest py-12 text-center text-sm text-on-surface-variant">
              {t.totalCustomers}: 0
            </div>
          ) : (
            <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest overflow-hidden divide-y divide-outline-variant/40 shadow-sm">
              {visible.map((c) => {
                const isSelected = selected?.id === c.id;
                const hasDebt = c.outstanding_paise > 0;
                return (
                  <div
                    key={c.id}
                    onClick={() => void selectCustomer(c)}
                    className={`flex items-center gap-3 p-4 cursor-pointer transition-colors ${
                      isSelected ? "bg-secondary-container/25" : "hover:bg-surface-low"
                    }`}
                  >
                    <div
                      className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 font-display font-extrabold text-sm ${
                        hasDebt
                          ? "bg-tertiary-fixed text-tertiary"
                          : "bg-secondary-container/70 text-primary"
                      }`}
                    >
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-on-surface">{c.name}</div>
                      {c.phone && (
                        <div className="text-xs text-on-surface-variant flex items-center gap-1 mt-0.5">
                          <Phone className="h-3 w-3" />
                          {c.phone}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      {hasDebt ? (
                        <>
                          <div className="text-sm font-display font-extrabold tabular-nums text-udhaar">
                            {formatINR(c.outstanding_paise)}
                          </div>
                          <div className="text-[11px] font-semibold text-udhaar">{t.dueLabel}</div>
                        </>
                      ) : (
                        <div className="rounded-full bg-secondary-container/60 px-2.5 py-0.5 text-xs font-bold text-primary">
                          {t.settledLabel}
                        </div>
                      )}
                    </div>
                    <ChevronRight
                      className={`h-4 w-4 text-on-surface-variant shrink-0 transition-transform ${
                        isSelected ? "rotate-90 text-primary" : ""
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {selected && (
          <div className="w-full lg:w-96 shrink-0">
            <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 space-y-4 shadow-sm lg:sticky lg:top-24">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-display font-extrabold text-on-surface">
                    {selected.name}
                  </h2>
                  {selected.phone && (
                    <div className="text-xs text-on-surface-variant">{selected.phone}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="p-1.5 rounded-full hover:bg-surface-container"
                  aria-label={t.close}
                >
                  <X className="h-4 w-4 text-on-surface-variant" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-2xl bg-surface-low p-3">
                  <div className="text-on-surface-variant">{t.filterUdhaar}</div>
                  <div className="mt-0.5 font-extrabold text-on-surface tabular-nums">
                    {formatINR(selected.total_credit_paise)}
                  </div>
                </div>
                <div className="rounded-2xl bg-tertiary-fixed/40 p-3">
                  <div className="text-tertiary flex items-center gap-1">
                    <IndianRupee className="h-3 w-3" /> {t.dueLabel}
                  </div>
                  <div className="mt-0.5 font-extrabold text-tertiary tabular-nums">
                    {formatINR(selected.outstanding_paise)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReceiptTarget({ customer: selected })}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-xs font-bold text-white hover:bg-primary-container transition-colors"
              >
                <Receipt className="h-4 w-4" /> {t.digitalBillReceipt}
              </button>

              <div className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                {t.txHistory} ({history.length})
              </div>
              {history.length === 0 ? (
                <div className="text-xs text-on-surface-variant text-center py-4">{t.settledLabel}</div>
              ) : (
                <div className="space-y-1 max-h-72 overflow-y-auto no-scrollbar">
                  {history.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between py-2 text-xs border-b border-outline-variant/40 last:border-0"
                    >
                      <div>
                        <span
                          className={`font-bold ${
                            tx.type === "credit_sale" ? "text-udhaar" : "text-secondary"
                          }`}
                        >
                          {intentLabel(tx.type, uiLanguage)}
                        </span>
                        <div className="text-on-surface-variant">{formatDateTime(tx.created_at)}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold tabular-nums">{formatINR(tx.total_amount_paise)}</span>
                        <button
                          type="button"
                          onClick={() => setReceiptTarget({ tx })}
                          className="p-1 rounded hover:bg-surface-container"
                          aria-label={t.openReceipt}
                        >
                          <Receipt className="h-3.5 w-3.5 text-primary" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {receiptTarget && (
        <CustomerReceiptModal
          open={true}
          shopName={shopName}
          upiId={upiId}
          transaction={receiptTarget.tx}
          customer={receiptTarget.customer}
          customerTransactions={history}
          uiLanguage={uiLanguage}
          onClose={() => setReceiptTarget(null)}
        />
      )}
    </div>
  );
};
