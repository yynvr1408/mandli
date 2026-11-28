import React, { useEffect, useState } from "react";
import { UserPlus, Phone } from "lucide-react";
import { mandliApi } from "../api/client";
import { getLanguagePack } from "../i18n/translations";
import type { CustomerBalance, Transaction } from "../types/mandli";
import { formatDateTime, formatINR, intentLabel } from "../utils/format";

export const CustomersPage: React.FC<{
  refreshTrigger: number;
  uiLanguage: string;
  onDataChanged: () => void;
}> = ({ refreshTrigger, uiLanguage, onDataChanged }) => {
  const t = getLanguagePack(uiLanguage).strings;
  const [customers, setCustomers] = useState<CustomerBalance[]>([]);
  const [selected, setSelected] = useState<CustomerBalance | null>(null);
  const [history, setHistory] = useState<Transaction[]>([]);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");

  const load = async () => {
    const data = await mandliApi.getCustomers();
    setCustomers(data);
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  const selectCustomer = async (c: CustomerBalance) => {
    setSelected(c);
    const txs = await mandliApi.getCustomerTransactions(c.id);
    setHistory(txs);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await mandliApi.createCustomer(newName.trim(), newPhone.trim() || undefined);
    setNewName("");
    setNewPhone("");
    await load();
    onDataChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            {t.customersTitle} ({customers.length})
          </h2>
          <p className="text-xs text-slate-500">{t.customersSubtitle}</p>
        </div>

        <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Customer name"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700"
          >
            <UserPlus className="h-4 w-4" /> Add Customer
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {customers.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => void selectCustomer(c)}
              className={`text-left rounded-2xl border p-4 bg-white shadow-sm transition-all hover:border-indigo-400 ${
                selected?.id === c.id ? "border-indigo-600 ring-2 ring-indigo-100" : "border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-slate-900">{c.name}</div>
                  {c.phone && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Phone className="h-3 w-3" /> {c.phone}
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-slate-500">Outstanding</span>
                <span
                  className={`text-sm font-extrabold ${
                    c.outstanding_paise > 0 ? "text-amber-700" : "text-emerald-700"
                  }`}
                >
                  {formatINR(c.outstanding_paise)}
                </span>
              </div>
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            {selected ? `${selected.name} — Ledger` : "Customer History"}
          </h3>
          {!selected ? (
            <p className="py-8 text-center text-xs text-slate-500">Select a customer card to inspect transactions.</p>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span>Total Credit Given:</span>
                  <strong>{formatINR(selected.total_credit_paise)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Total Repaid:</span>
                  <strong className="text-emerald-700">{formatINR(selected.total_repaid_paise)}</strong>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1">
                  <span>Current Balance:</span>
                  <strong className="text-amber-700">{formatINR(selected.outstanding_paise)}</strong>
                </div>
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {history.map((tx) => (
                  <div key={tx.id} className="py-2 text-xs flex justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-800">{intentLabel(tx.type)}</div>
                      <div className="text-slate-400">{formatDateTime(tx.created_at)}</div>
                    </div>
                    <div className="font-bold text-slate-900">{formatINR(tx.total_amount_paise)}</div>
                  </div>
                ))}
                {history.length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-400">No transactions yet.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
