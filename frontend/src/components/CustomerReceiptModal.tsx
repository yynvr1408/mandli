import React, { useState } from "react";
import {
  X,
  Volume2,
  Printer,
  Copy,
  Check,
  Share2,
  ReceiptText,
  UserCheck,
  Store,
} from "lucide-react";
import type { CustomerBalance, LanguageLocale, Transaction } from "../types/mandli";
import { getLanguagePack, translateItemLabel } from "../i18n/translations";
import { formatDateTime, formatINR, intentLabel } from "../utils/format";
import { speakSmart } from "../voice/TtsService";

interface Props {
  open: boolean;
  onClose: () => void;
  shopName?: string;
  upiId?: string;
  uiLanguage?: string;
  transaction?: Transaction | null;
  customer?: CustomerBalance | null;
  customerTransactions?: Transaction[];
}

export const CustomerReceiptModal: React.FC<Props> = ({
  open,
  onClose,
  shopName = "Mandli Partner Store",
  upiId,
  uiLanguage = "en-IN",
  transaction,
  customer,
  customerTransactions = [],
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;
  if (!transaction && !customer) return null;

  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const voiceLang: LanguageLocale = pack.voiceSupported
    ? (pack.locale as LanguageLocale)
    : pack.voiceLocaleFallback;

  const isSingleTx = Boolean(transaction);
  const recipientName = transaction?.customer_name || customer?.name || t.customerLabel;
  const isCredit =
    transaction?.type === "credit_sale" || Boolean(customer && customer.outstanding_paise > 0);
  const totalAmountPaise = transaction
    ? transaction.total_amount_paise
    : customer?.outstanding_paise || 0;
  const dateLabel = transaction
    ? formatDateTime(transaction.created_at)
    : formatDateTime(new Date().toISOString());

  const lineItems = transaction?.items?.length
    ? transaction.items.map((it) => ({
        title: translateItemLabel(it.item_name, uiLanguage),
        qty: `${it.quantity} ${it.unit}`.trim(),
        amountPaise: it.total_amount_paise,
      }))
    : transaction
      ? [
          {
            title: intentLabel(transaction.type, uiLanguage),
            qty: transaction.notes || transaction.raw_utterance || t.savedStatus,
            amountPaise: transaction.total_amount_paise,
          },
        ]
      : customerTransactions.slice(0, 6).map((tx) => ({
          title: tx.items?.[0]?.item_name
            ? translateItemLabel(tx.items[0].item_name, uiLanguage)
            : intentLabel(tx.type, uiLanguage),
          qty: formatDateTime(tx.created_at),
          amountPaise: tx.total_amount_paise,
        }));

  const buildShareMessage = () => {
    const lines = [
      `*${shopName}* — ${t.digitalStoreReceipt}`,
      `${t.customerLabel}: ${recipientName}`,
      `${dateLabel}`,
      transaction ? `${intentLabel(transaction.type, uiLanguage)}` : t.navUdhaar,
      "---",
      ...lineItems.map((l) => `• ${l.title} (${l.qty}): ${formatINR(l.amountPaise)}`),
      "---",
      `*${customer && !transaction ? t.totalBalanceDue : t.billTotal}: ${formatINR(totalAmountPaise)}*`,
    ];
    if (upiId) {
      lines.push(`${t.payViaUpi}: ${upiId}`);
    }
    return lines.join("\n");
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildShareMessage());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSpeakBill = () => {
    const summary =
      voiceLang === "hi-IN"
        ? `${recipientName} जी, कुल राशि ${Math.round(totalAmountPaise / 100)} रुपये है। धन्यवाद।`
        : voiceLang === "te-IN"
          ? `${recipientName} గారు, మొత్తం బిల్లు ${Math.round(totalAmountPaise / 100)} రూపాయలు. ధన్యవాదాలు.`
          : `${recipientName}, your receipt total is ${formatINR(totalAmountPaise)}. Thank you.`;
    void speakSmart(summary, voiceLang, navigator.onLine);
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(buildShareMessage())}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.digitalStoreReceipt}
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary-deep/75 p-4 backdrop-blur-sm"
      dir={pack.direction}
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-surface-lowest shadow-2xl border border-outline-variant/60">
        {/* Top Green Brand Banner */}
        <div className="bg-gradient-to-br from-primary to-primary-container px-5 py-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="no-print absolute right-4 top-4 rounded-xl bg-white/15 p-2 text-white hover:bg-white/25 transition-colors"
            aria-label={t.close}
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-primary font-display font-extrabold text-lg shadow-sm shrink-0">
              M
            </div>
            <div className="min-w-0 pr-8">
              <div className="text-[11px] font-bold uppercase tracking-wider text-secondary-fixed">
                {t.digitalStoreReceipt}
              </div>
              <h2 className="text-base md:text-lg font-extrabold leading-snug flex items-start gap-1.5">
                <Store className="h-4 w-4 shrink-0 text-secondary-fixed mt-1" />
                <span>{shopName}</span>
              </h2>
            </div>
          </div>
        </div>

        {/* Receipt Body */}
        <div className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 rounded-2xl bg-surface-low p-3.5 border border-outline-variant/40">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                {t.customerLabel}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-base font-extrabold text-on-surface">
                <UserCheck className="h-4 w-4 text-primary shrink-0" />
                <span>{recipientName}</span>
              </div>
              <div className="mt-0.5 text-xs text-on-surface-variant">{dateLabel}</div>
            </div>

            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                isCredit
                  ? "bg-tertiary-fixed text-tertiary"
                  : "bg-secondary-container text-primary"
              }`}
            >
              {isSingleTx
                ? isCredit
                  ? t.filterUdhaar
                  : `${t.savedStatus} (${transaction?.payment_method?.toUpperCase() || "CASH"})`
                : isCredit
                  ? t.dueLabel
                  : t.settledLabel}
            </span>
          </div>

          {/* Itemized Breakdown */}
          <div className="rounded-2xl border border-outline-variant/60 bg-parchment p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              <ReceiptText className="h-3.5 w-3.5 text-primary" />
              <span>{isSingleTx ? t.productLabel : t.txHistory}</span>
            </div>

            <div className="divide-y divide-outline-variant/40">
              {lineItems.length === 0 ? (
                <div className="py-3 text-xs text-on-surface-variant">{t.settledLabel}</div>
              ) : (
                lineItems.map((row, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div className="min-w-0">
                      <div className="font-bold text-on-surface truncate">{row.title}</div>
                      <div className="text-xs text-on-surface-variant truncate">{row.qty}</div>
                    </div>
                    <div className="font-extrabold text-on-surface tabular-nums shrink-0">
                      {formatINR(row.amountPaise)}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t-2 border-dashed border-outline-variant pt-3 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-on-surface-variant">
                {isSingleTx ? t.billTotal : t.totalBalanceDue}
              </span>
              <span
                className={`text-2xl font-display font-extrabold tabular-nums ${
                  isCredit ? "text-tertiary-container" : "text-primary"
                }`}
              >
                {formatINR(totalAmountPaise)}
              </span>
            </div>
          </div>

          {upiId && (
            <div className="rounded-xl bg-surface-low px-3.5 py-2.5 text-xs flex items-center justify-between border border-outline-variant/40">
              <span className="font-semibold text-on-surface-variant">{t.yourShopUpiId}</span>
              <span className="font-bold text-primary select-all">{upiId}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="no-print grid grid-cols-2 gap-2.5 pt-1">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-xs font-bold text-white shadow-sm hover:bg-primary-container transition-colors"
            >
              <Share2 className="h-4 w-4" />
              {t.shareWhatsapp}
            </a>
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-lowest px-4 py-3 text-xs font-bold text-on-surface hover:bg-surface-container transition-colors"
            >
              {copied ? <Check className="h-4 w-4 text-secondary" /> : <Copy className="h-4 w-4 text-primary" />}
              {copied ? t.copied : t.copyReceipt}
            </button>
            <button
              type="button"
              onClick={handleSpeakBill}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-surface-container px-4 py-3 text-xs font-bold text-primary hover:bg-surface-high transition-colors"
            >
              <Volume2 className="h-4 w-4" />
              {t.hearSummary}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-surface-container px-4 py-3 text-xs font-bold text-on-surface hover:bg-surface-high transition-colors"
            >
              <Printer className="h-4 w-4" />
              {t.printSavePdf}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
