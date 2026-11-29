import React, { useEffect, useState } from "react";
import {
  MessageSquarePlus,
  Check,
  X,
  Copy,
  Volume2,
  Download,
  IndianRupee,
  Users,
  AlertCircle,
  ChevronRight,
  RefreshCw,
  Receipt,
  Share2,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { CustomerReceiptModal } from "../components/CustomerReceiptModal";
import { LoadErrorBanner } from "../components/LoadErrorBanner";
import { getLanguagePack } from "../i18n/translations";
import type { CustomerBalance, LanguageLocale, Reminder, Transaction } from "../types/mandli";
import { formatDateTime, formatINR, generateUuid, intentLabel } from "../utils/format";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildUdhaarIntention } from "../voice/intentionBuilders";
import { speakSmart } from "../voice/TtsService";

const VOICE_LANGS: { code: LanguageLocale; native: string }[] = [
  { code: "te-IN", native: "తెలుగు" },
  { code: "hi-IN", native: "हिन्दी" },
  { code: "en-IN", native: "English" },
];

export const UdhaarPage: React.FC<{
  refreshTrigger: number;
  uiLanguage: string;
  onDataChanged: () => void;
}> = ({ refreshTrigger, uiLanguage, onDataChanged }) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const fallbackVoice: LanguageLocale = pack.voiceSupported
    ? (pack.locale as LanguageLocale)
    : pack.voiceLocaleFallback;
  const { publishIntention } = useIntentionGuide();

  const [debtors, setDebtors] = useState<CustomerBalance[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [remLang, setRemLang] = useState<LanguageLocale>(fallbackVoice);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [selectedDebtor, setSelectedDebtor] = useState<CustomerBalance | null>(null);
  const [debtorHistory, setDebtorHistory] = useState<Transaction[]>([]);
  const [receiptTarget, setReceiptTarget] = useState<{
    tx?: Transaction | null;
    customer?: CustomerBalance | null;
    history?: Transaction[];
  } | null>(null);
  const [shopName, setShopName] = useState("Mandli Partner Store");
  const [upiId, setUpiId] = useState<string | undefined>(undefined);

  const [payingDebtor, setPayingDebtor] = useState<CustomerBalance | null>(null);
  const [payRupees, setPayRupees] = useState("");
  const [payMethod, setPayMethod] = useState<"cash" | "upi">("cash");
  const [payBusy, setPayBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setRemLang(fallbackVoice);
  }, [fallbackVoice]);

  const load = async () => {
    setLoadError(null);
    try {
      const [d, r, shopsRes, payRes] = await Promise.all([
        mandliApi.getDebtors(),
        mandliApi.getReminders(),
        mandliApi.getShops().catch(() => ({ shops: [] })),
        mandliApi.getPaymentsOverview().catch(() => ({ account: null })),
      ]);
      setDebtors(d);
      setReminders(r);
      setLoaded(true);
      if (shopsRes.shops?.length) setShopName(shopsRes.shops[0].name);
      if (payRes.account?.upi_id) setUpiId(payRes.account.upi_id);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load udhaar accounts.");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  useEffect(() => {
    if (!loaded) return;
    const { intentionLabel, displayText, spokenText } = buildUdhaarIntention(
      remLang,
      debtors,
      uiLanguage
    );
    const total = debtors.reduce((s, d) => s + d.outstanding_paise, 0);
    publishIntention({
      route: "/udhaar",
      signature: `${debtors.length}-${total}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: remLang,
    });
  }, [loaded, debtors, remLang, uiLanguage, publishIntention]);

  const safeRun = async (fn: () => Promise<void>, fallbackMsg: string) => {
    setLoadError(null);
    try {
      await fn();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : fallbackMsg);
    }
  };

  const selectDebtor = (debtor: CustomerBalance) => {
    if (selectedDebtor?.id === debtor.id) {
      setSelectedDebtor(null);
      return;
    }
    setSelectedDebtor(debtor);
    return safeRun(async () => {
      const txs = await mandliApi.getCustomerTransactions(debtor.id);
      setDebtorHistory(txs);
    }, "Could not load customer history.");
  };

  const openStatementReceipt = (debtor: CustomerBalance) =>
    safeRun(async () => {
      const txs = await mandliApi.getCustomerTransactions(debtor.id);
      setReceiptTarget({ customer: debtor, history: txs });
    }, "Could not load statement receipt.");

  const openCollectModal = (debtor: CustomerBalance) => {
    setPayingDebtor(debtor);
    setPayRupees(String(Math.round(debtor.outstanding_paise / 100)));
    setPayMethod("cash");
  };

  const submitRepayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDebtor) return;
    const rupees = parseFloat(payRupees);
    if (!Number.isFinite(rupees) || rupees <= 0) return;
    setPayBusy(true);
    try {
      await safeRun(async () => {
        await mandliApi.createTransaction({
          operation_id: generateUuid(),
          type: "repayment",
          customer_id: payingDebtor.id,
          customer_name: payingDebtor.name,
          total_amount_paise: Math.round(rupees * 100),
          payment_method: payMethod,
          language: remLang,
          source_mode: "manual",
          notes: `Udhaar collected (${payMethod.toUpperCase()})`,
        });
        setPayingDebtor(null);
        await load();
        onDataChanged();
      }, "Could not save repayment.");
    } finally {
      setPayBusy(false);
    }
  };

  const createDraft = (customerId: string) =>
    safeRun(async () => {
      await mandliApi.createReminder(customerId, remLang);
      await load();
      onDataChanged();
    }, "Could not create reminder draft.");

  const approve = (id: string) =>
    safeRun(async () => {
      await mandliApi.approveReminder(id);
      await load();
      onDataChanged();
    }, "Could not approve reminder.");

  const cancel = (id: string) =>
    safeRun(async () => {
      await mandliApi.cancelReminder(id);
      await load();
      onDataChanged();
    }, "Could not cancel reminder.");

  const copyDraft = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const playVoiceReminder = async (rem: Reminder) => {
    setTtsNotice(null);
    const res = await speakSmart(rem.draft_text, rem.language, navigator.onLine);
    if (res.audioBase64) {
      setAudioUrls((prev) => ({
        ...prev,
        [rem.id]: `data:audio/mpeg;base64,${res.audioBase64}`,
      }));
    } else if (!res.spoken) {
      setTtsNotice(t.copied);
    }
  };

  const totalOutstanding = debtors.reduce((s, d) => s + d.outstanding_paise, 0);
  const sortedDebtors = [...debtors].sort((a, b) => b.outstanding_paise - a.outstanding_paise);

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
            {t.udhaarTitle}
          </h1>
          <p className="text-sm text-on-surface-variant">{t.udhaarSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-surface-lowest border border-outline-variant p-1.5 shadow-sm max-w-full">
          <Volume2 className="h-4 w-4 text-primary ml-1.5 shrink-0" />
          {VOICE_LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setRemLang(l.code)}
              className={`rounded-xl px-2.5 py-1 text-xs font-bold transition-colors ${
                remLang === l.code
                  ? "bg-primary text-white"
                  : "text-on-surface-variant hover:bg-surface-container"
              }`}
            >
              {l.native}
            </button>
          ))}
        </div>
      </div>

      <LoadErrorBanner message={loadError} retryLabel={t.retryAction} onRetry={() => void load()} />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
        <div className="min-w-0 rounded-xl bg-surface-lowest border border-outline-variant border-l-4 border-l-udhaar p-4 sm:p-5 shadow-card">
          <div className="flex items-center gap-1.5 mb-1 min-w-0">
            <IndianRupee className="h-4 w-4 text-udhaar shrink-0" />
            <span className="text-[11px] sm:text-xs font-bold text-tertiary uppercase tracking-wider truncate">
              {t.pendingUdhaar}
            </span>
          </div>
          <div className="text-xl sm:text-2xl md:text-3xl font-display font-extrabold text-tertiary tabular-nums">
            {formatINR(totalOutstanding)}
          </div>
          <div className="text-xs font-medium text-tertiary/80 mt-1">
            {debtors.length} {t.navCustomers}
          </div>
        </div>
        <div className="min-w-0 rounded-xl bg-surface-lowest border border-outline-variant p-4 sm:p-5 shadow-sm">
          <div className="flex items-center gap-1.5 mb-1 min-w-0">
            <AlertCircle className="h-4 w-4 text-secondary shrink-0" />
            <span className="text-[11px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider truncate">
              {t.draftReminder}
            </span>
          </div>
          <div className="text-xl sm:text-2xl md:text-3xl font-display font-extrabold text-on-surface tabular-nums">
            {reminders.length}
          </div>
          <div className="text-xs font-medium text-on-surface-variant mt-1">
            {reminders.filter((r) => r.status === "draft").length} {t.awaitingMatch}
          </div>
        </div>
      </div>

      {ttsNotice && (
        <div className="rounded-xl border border-outline-variant bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant">
          {ttsNotice}
        </div>
      )}

      <div className="flex gap-5 items-start">
        <div className="flex-1 min-w-0 space-y-6">
          <div className="rounded-xl border border-outline-variant bg-surface-lowest overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/40">
              <h2 className="text-base font-display font-extrabold text-on-surface flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" /> {t.pendingBalancesTitle}
              </h2>
              <button
                type="button"
                onClick={() => void load()}
                className="p-1.5 rounded-xl hover:bg-surface-container text-on-surface-variant"
                aria-label={t.refresh}
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            {sortedDebtors.length === 0 ? (
              <div className="py-12 text-center text-sm text-on-surface-variant">{t.settledLabel}</div>
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {sortedDebtors.map((debtor, rank) => {
                  const isSelected = selectedDebtor?.id === debtor.id;
                  return (
                    <div
                      key={debtor.id}
                      className={`p-4 transition-colors ${
                        isSelected ? "bg-secondary-container/25" : "hover:bg-surface-low"
                      }`}
                    >
                      <div
                        className="flex items-center gap-3 cursor-pointer"
                        onClick={() => void selectDebtor(debtor)}
                      >
                        <div className="h-8 w-8 rounded-full bg-primary text-white flex items-center justify-center shrink-0 text-xs font-extrabold">
                          #{rank + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-on-surface">{debtor.name}</div>
                          <div className="text-xs text-on-surface-variant">
                            {formatDateTime(debtor.oldest_unpaid_at)} · {t.filterRepaid}:{" "}
                            {formatINR(debtor.total_repaid_paise)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-base font-display font-extrabold tabular-nums text-udhaar">
                            {formatINR(debtor.outstanding_paise)}
                          </div>
                        </div>
                        <ChevronRight
                          className={`h-4 w-4 text-on-surface-variant shrink-0 transition-transform ${
                            isSelected ? "rotate-90 text-primary" : ""
                          }`}
                        />
                      </div>

                      <div className="flex flex-wrap gap-2 mt-3 sm:pl-11">
                        <button
                          type="button"
                          onClick={() => openCollectModal(debtor)}
                          className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-container transition-colors"
                        >
                          <IndianRupee className="h-3.5 w-3.5" /> {t.recordPayment}
                        </button>
                        <button
                          type="button"
                          onClick={() => void createDraft(debtor.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-surface-container px-3 py-1.5 text-xs font-bold text-primary hover:bg-surface-high transition-colors"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" /> {t.draftReminder}
                        </button>
                        <button
                          type="button"
                          onClick={() => void openStatementReceipt(debtor)}
                          className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-lowest px-2.5 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-low transition-colors"
                        >
                          <Receipt className="h-3.5 w-3.5 text-primary" /> {t.openReceipt}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Prepared Reminder Drafts Queue */}
          <div className="rounded-xl border border-outline-variant bg-surface-lowest p-5 shadow-sm space-y-4">
            <h2 className="text-base font-display font-extrabold text-on-surface">
              {t.draftReminder} ({reminders.length})
            </h2>

            {reminders.length > 0 && (
              <div className="space-y-3">
                {reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="rounded-xl border border-outline-variant bg-surface-low p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-on-surface">{rem.customer_name}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            rem.status === "approved"
                              ? "bg-secondary-container text-primary"
                              : rem.status === "cancelled"
                                ? "bg-surface-high text-on-surface-variant"
                                : "bg-tertiary-fixed text-tertiary"
                          }`}
                        >
                          {rem.status === "approved" ? t.approve : rem.status}
                        </span>
                      </div>
                      <span className="text-xs font-extrabold text-udhaar tabular-nums">
                        {formatINR(rem.outstanding_paise)}
                      </span>
                    </div>

                    <p className="rounded-xl border border-outline-variant/50 bg-surface-lowest p-3 text-xs text-on-surface leading-relaxed break-words">
                      {rem.draft_text}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void playVoiceReminder(rem)}
                        className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-lowest px-3 py-1.5 text-xs font-bold text-primary hover:bg-surface-container"
                      >
                        <Volume2 className="h-3.5 w-3.5" /> {t.playVoiceNote}
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyDraft(rem.id, rem.draft_text)}
                        className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-lowest px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-container"
                      >
                        <Copy className="h-3.5 w-3.5" /> {copiedId === rem.id ? t.copied : t.copyReceipt}
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(rem.draft_text)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-secondary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary"
                      >
                        <Share2 className="h-3.5 w-3.5" /> WhatsApp
                      </a>
                      {audioUrls[rem.id] && (
                        <a
                          href={audioUrls[rem.id]}
                          download={`reminder-${rem.customer_name}.mp3`}
                          className="inline-flex items-center gap-1 rounded-xl border border-secondary/30 bg-secondary-container/40 px-3 py-1.5 text-xs font-bold text-primary"
                        >
                          <Download className="h-3.5 w-3.5" /> MP3
                        </a>
                      )}
                      {rem.status === "draft" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void approve(rem.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-container"
                          >
                            <Check className="h-3.5 w-3.5" /> {t.approve}
                          </button>
                          <button
                            type="button"
                            onClick={() => void cancel(rem.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-udhaar/40 bg-tertiary-fixed/40 px-2.5 py-1.5 text-xs font-bold text-tertiary"
                          >
                            <X className="h-3.5 w-3.5" /> {t.cancel}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Debtor ledger panel (desktop) */}
        {selectedDebtor && (
          <div className="hidden lg:block w-80 shrink-0">
            <div className="rounded-xl border border-outline-variant bg-surface-lowest p-5 space-y-3 shadow-sm sticky top-24">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-display font-extrabold text-on-surface">
                    {selectedDebtor.name}
                  </div>
                  {selectedDebtor.phone && (
                    <div className="text-xs text-on-surface-variant">{selectedDebtor.phone}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDebtor(null)}
                  className="p-1.5 rounded-full hover:bg-surface-container"
                  aria-label={t.close}
                >
                  <X className="h-4 w-4 text-on-surface-variant" />
                </button>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-tertiary-fixed/50">
                <span className="text-xs font-bold text-tertiary">{t.dueLabel}</span>
                <span className="text-base font-display font-extrabold tabular-nums text-tertiary">
                  {formatINR(selectedDebtor.outstanding_paise)}
                </span>
              </div>
              {debtorHistory.length === 0 ? (
                <div className="text-xs text-on-surface-variant text-center py-4">{t.settledLabel}</div>
              ) : (
                <div className="space-y-1 max-h-72 overflow-y-auto no-scrollbar">
                  {debtorHistory.map((tx) => (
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

      {/* Collect Repayment Modal */}
      {payingDebtor && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4 bg-primary-deep/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-lowest border border-outline-variant p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-extrabold text-on-surface">
                {t.recordPayment} — {payingDebtor.name}
              </h3>
              <button
                type="button"
                onClick={() => setPayingDebtor(null)}
                className="p-1.5 rounded-full hover:bg-surface-container"
                aria-label={t.close}
              >
                <X className="h-4 w-4 text-on-surface-variant" />
              </button>
            </div>
            <form onSubmit={submitRepayment} className="space-y-3">
              <div className="rounded-xl bg-tertiary-fixed/40 px-3 py-2 text-xs text-tertiary font-semibold">
                {t.dueLabel}: <strong>{formatINR(payingDebtor.outstanding_paise)}</strong>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant">{t.amountLabel} (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payRupees}
                  onChange={(e) => setPayRupees(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-base font-extrabold text-on-surface"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(["cash", "upi"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMethod(m)}
                    className={`rounded-xl py-2 text-xs font-bold uppercase border ${
                      payMethod === m
                        ? "bg-primary text-white border-primary"
                        : "bg-surface-low text-on-surface-variant border-outline-variant"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPayingDebtor(null)}
                  className="flex-1 rounded-xl border border-outline-variant py-2.5 text-sm font-bold text-on-surface-variant"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={payBusy}
                  className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {payBusy ? t.thinking : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {receiptTarget && (
        <CustomerReceiptModal
          open={true}
          shopName={shopName}
          upiId={upiId}
          transaction={receiptTarget.tx}
          customer={receiptTarget.customer}
          customerTransactions={receiptTarget.history}
          uiLanguage={uiLanguage}
          onClose={() => setReceiptTarget(null)}
        />
      )}
    </div>
  );
};
