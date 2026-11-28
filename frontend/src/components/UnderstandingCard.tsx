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
  const previewPaise = Number.isFinite(parsedRupees) && parsedRupees >= 0 ? Math.round(parsedRupees * 100) : command.total_amount_paise || 0;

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
    online_voice: "Online Voice",
    offline_voice: "Offline Voice",
    external_dictation: "External Dictation (Wispr / OS)",
    manual_entry: "Manual Entry",
  };

  return (
    <div className="rounded-2xl border-2 border-indigo-500 bg-white p-5 shadow-lg">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            What I Understood · Confirmation Required
          </span>
          <h3 className="mt-1 text-xl font-bold text-slate-900">{intentLabel(command.intent)}</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onReplayReadback(readbackText)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Volume2 className="h-4 w-4 text-indigo-600" />
            Read Aloud
          </button>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Edit3 className="h-4 w-4" />
            {editing ? "Done Editing" : "Edit Fields"}
          </button>
        </div>
      </div>

      <p className="mt-3 rounded-xl bg-indigo-50 px-3.5 py-2.5 text-sm font-medium text-indigo-950">
        {readbackText}
      </p>

      {editing && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 border border-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          Editing fields binds your confirmation to the revised values before saving.
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-xs text-slate-500">Customer</div>
          {editing ? (
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-semibold"
            />
          ) : (
            <div className="mt-0.5 text-sm font-bold text-slate-900">{customer || "—"}</div>
          )}
        </div>

        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-xs text-slate-500">Product / Service</div>
          {editing ? (
            <input
              value={item}
              onChange={(e) => setItem(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-semibold"
            />
          ) : (
            <div className="mt-0.5 text-sm font-bold text-slate-900">{item || "—"}</div>
          )}
        </div>

        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-xs text-slate-500">Quantity & Unit</div>
          {editing ? (
            <div className="mt-1 flex gap-1">
              <input
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Qty"
                className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-semibold"
              />
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Unit"
                className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-semibold"
              />
            </div>
          ) : (
            <div className="mt-0.5 text-sm font-bold text-slate-900">
              {quantity ? `${quantity} ${unit}`.trim() : "—"}
            </div>
          )}
        </div>

        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-xs text-slate-500">Unit Price</div>
          <div className="mt-0.5 text-sm font-bold text-slate-900">
            {command.unit_price_paise != null ? formatINR(command.unit_price_paise) : "—"}
          </div>
        </div>

        <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200">
          <div className="text-xs text-emerald-700 font-medium">Total (Deterministic)</div>
          {editing ? (
            <input
              type="number"
              step="0.01"
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              className="mt-1 w-full rounded-lg border border-emerald-300 bg-white px-2 py-1 text-base font-extrabold text-emerald-900"
            />
          ) : (
            <div className="mt-0.5 text-lg font-extrabold text-emerald-800">{formatINR(previewPaise)}</div>
          )}
        </div>

        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-xs text-slate-500">Language & Source</div>
          <div className="mt-0.5 text-xs font-semibold text-slate-800">
            {command.language} · {sourceLabels[inputSource]}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
        <span>
          Language: <strong className="text-slate-700">{command.language}</strong>
        </span>
        <span>·</span>
        <span>
          Source: <strong className="text-slate-700">{sourceLabels[inputSource]}</strong>
        </span>
        {command.confidence.speech_recognition != null && (
          <>
            <span>·</span>
            <span>
              Voice Clarity:{" "}
              <strong className="text-slate-700">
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
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-base font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
        >
          <Check className="h-5 w-5" />
          {busy ? "Recording..." : "Confirm & Save to Ledger"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-base font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
        >
          <X className="h-5 w-5" />
          Cancel (No)
        </button>
      </div>
    </div>
  );
};
