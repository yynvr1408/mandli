import React, { useEffect, useState } from "react";
import { Check, Volume2, X, Edit3, ShieldAlert } from "lucide-react";
import type { ExtractedCommand, InputSource } from "../types/mandli";
import { formatINR, intentLabel } from "../utils/format";

interface Props {
  command: ExtractedCommand;
  readbackText: string;
  inputSource: InputSource;
  busy: boolean;
  onConfirm: (editedCommand?: ExtractedCommand) => void;
  onCancel: () => void;
  onReplayReadback: (text: string) => void;
}

export const UnderstandingCard: React.FC<Props> = ({
  command,
  readbackText,
  inputSource,
  busy,
  onConfirm,
  onCancel,
  onReplayReadback,
}) => {
  const [editing, setEditing] = useState(false);
  const [customer, setCustomer] = useState(command.customer || "");
  const [item, setItem] = useState(command.item || "");
  const [quantity, setQuantity] = useState(command.quantity != null ? String(command.quantity) : "");
  const [unit, setUnit] = useState(command.unit || "");
  const [amountRupees, setAmountRupees] = useState(
    command.total_amount_paise != null ? String(command.total_amount_paise / 100) : ""
  );
  const [notes, setNotes] = useState(command.notes || "");

  useEffect(() => {
    setEditing(false);
    setCustomer(command.customer || "");
    setItem(command.item || "");
    setQuantity(command.quantity != null ? String(command.quantity) : "");
    setUnit(command.unit || "");
    setAmountRupees(command.total_amount_paise != null ? String(command.total_amount_paise / 100) : "");
    setNotes(command.notes || "");
  }, [command]);

  const parsedRupees = Number.parseFloat(amountRupees);
  const previewPaise =
    Number.isFinite(parsedRupees) && parsedRupees >= 0
      ? Math.round(parsedRupees * 100)
      : command.total_amount_paise || 0;

  const isCreditIntent = command.intent === "credit_sale" || command.intent === "expense";

  const handleConfirmClick = () => {
    if (!editing) {
      onConfirm();
      return;
    }
    const updated: ExtractedCommand = {
      ...command,
      customer: customer.trim() || null,
      item: item.trim() || null,
      quantity: quantity.trim() ? quantity.trim() : null,
      unit: unit.trim() || null,
      total_amount_paise: previewPaise,
      unit_price_paise:
        quantity.trim() && Number(quantity) > 0
          ? Math.round(previewPaise / Number(quantity))
          : command.unit_price_paise,
      notes: notes.trim() || null,
    };
    onConfirm(updated);
  };

  const sourceLabels: Record<InputSource, string> = {
    online_voice: "Voice",
    offline_voice: "Offline Voice",
    external_dictation: "Voice Typing",
    manual_entry: "Typed",
  };

  return (
    <div className="rounded-3xl border-2 border-primary bg-surface-lowest p-5 shadow-xl">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/40 pb-3">
        <div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${
              isCreditIntent ? "bg-tertiary-fixed text-tertiary" : "bg-secondary-container text-primary"
            }`}
          >
            Confirm Entry
          </span>
          <h3 className="mt-1 text-xl font-display font-extrabold text-on-surface">
            {intentLabel(command.intent)}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onReplayReadback(readbackText)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/70 bg-surface-low px-3 py-2 text-xs font-bold text-primary hover:bg-surface-container"
          >
            <Volume2 className="h-4 w-4 text-primary" />
            Read Aloud
          </button>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/70 bg-surface-lowest px-3 py-2 text-xs font-bold text-on-surface hover:bg-surface-container"
          >
            <Edit3 className="h-4 w-4" />
            {editing ? "Done Editing" : "Edit Fields"}
          </button>
        </div>
      </div>

      <p className="mt-3 rounded-2xl bg-surface-low border border-outline-variant/40 px-4 py-3 text-sm font-semibold text-primary">
        {readbackText}
      </p>

      {editing && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-tertiary-fixed/70 px-3 py-2 text-xs font-semibold text-tertiary border border-udhaar/30">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          Review your edits below, then tap Confirm to save.
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-surface-low p-3">
          <div className="text-[11px] font-semibold text-on-surface-variant">Customer</div>
          {editing ? (
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-lowest px-2 py-1 text-sm font-semibold"
            />
          ) : (
            <div className="mt-0.5 text-sm font-extrabold text-on-surface">{customer || "—"}</div>
          )}
        </div>

        <div className="rounded-2xl bg-surface-low p-3">
          <div className="text-[11px] font-semibold text-on-surface-variant">Product / Service</div>
          {editing ? (
            <input
              value={item}
              onChange={(e) => setItem(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-lowest px-2 py-1 text-sm font-semibold"
            />
          ) : (
            <div className="mt-0.5 text-sm font-extrabold text-on-surface">{item || "—"}</div>
          )}
        </div>

        <div className="rounded-2xl bg-surface-low p-3">
          <div className="text-[11px] font-semibold text-on-surface-variant">Quantity & Unit</div>
          {editing ? (
            <div className="mt-1 flex gap-1">
              <input
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Qty"
                className="w-1/2 rounded-lg border border-outline-variant bg-surface-lowest px-2 py-1 text-sm font-semibold"
              />
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Unit"
                className="w-1/2 rounded-lg border border-outline-variant bg-surface-lowest px-2 py-1 text-sm font-semibold"
              />
            </div>
          ) : (
            <div className="mt-0.5 text-sm font-extrabold text-on-surface tabular-nums">
              {quantity ? `${quantity} ${unit}`.trim() : "—"}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-surface-low p-3">
          <div className="text-[11px] font-semibold text-on-surface-variant">Unit Price</div>
          <div className="mt-0.5 text-sm font-extrabold text-on-surface tabular-nums">
            {command.unit_price_paise != null ? formatINR(command.unit_price_paise) : "—"}
          </div>
        </div>

        <div
          className={`rounded-2xl p-3 border ${
            isCreditIntent
              ? "bg-tertiary-fixed/60 border-udhaar/30"
              : "bg-secondary-container/50 border-secondary/30"
          }`}
        >
          <div
            className={`text-[11px] font-bold ${
              isCreditIntent ? "text-tertiary" : "text-primary"
            }`}
          >
            Total Amount
          </div>
          {editing ? (
            <input
              type="number"
              step="0.01"
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-lowest px-2 py-1 text-base font-extrabold text-on-surface"
            />
          ) : (
            <div
              className={`mt-0.5 text-lg font-display font-extrabold tabular-nums ${
                isCreditIntent ? "text-tertiary-container" : "text-primary"
              }`}
            >
              {formatINR(previewPaise)}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-surface-low p-3">
          <div className="text-[11px] font-semibold text-on-surface-variant">Language & Source</div>
          <div className="mt-0.5 text-xs font-bold text-on-surface">
            {command.language} · {sourceLabels[inputSource]}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
        <span>
          Language: <strong className="text-on-surface">{command.language}</strong>
        </span>
        <span>·</span>
        <span>
          Source: <strong className="text-on-surface">{sourceLabels[inputSource]}</strong>
        </span>
        {command.confidence.speech_recognition != null && (
          <>
            <span>·</span>
            <span>
              Voice Clarity:{" "}
              <strong className="text-on-surface">
                {Math.round(command.confidence.speech_recognition * 100)}%
              </strong>
            </span>
          </>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          disabled={busy}
          onClick={handleConfirmClick}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-primary to-primary-container px-5 py-3.5 text-base font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition-opacity"
        >
          <Check className="h-5 w-5" />
          {busy ? "Recording..." : "Confirm & Save to Ledger"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-udhaar/40 bg-tertiary-fixed/70 px-5 py-3.5 text-base font-bold text-tertiary hover:bg-tertiary-fixed disabled:opacity-50 transition-colors"
        >
          <X className="h-5 w-5" />
          Cancel (No)
        </button>
      </div>
    </div>
  );
};
