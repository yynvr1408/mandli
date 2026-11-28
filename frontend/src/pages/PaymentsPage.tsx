import React, { useEffect, useState } from "react";
import {
  Volume2,
  Landmark,
  CheckCircle2,
  QrCode,
  Sparkles,
  UserCheck,
  ShoppingBag,
  X,
  BellRing,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { formatDateTime, formatINR } from "../utils/format";
import { playSuccessChime } from "../voice/Earcons";
import { speakSmart } from "../voice/TtsService";
import { SimulatedBadge } from "../components/StatusBadges";

export const PaymentsPage: React.FC<{ refreshTrigger: number; onDataChanged: () => void }> = ({
  refreshTrigger,
  onDataChanged,
}) => {
  const [account, setAccount] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [savingAccount, setSavingAccount] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [simProvider, setSimProvider] = useState("PhonePe");
  const [simPayer, setSimPayer] = useState("Ramesh");
  const [simAmount, setSimAmount] = useState("350");
  const [latestAnnouncement, setLatestAnnouncement] = useState<string | null>(null);

  const load = async () => {
    const res = await mandliApi.getPaymentsOverview();
    setAccount(res.account);
    setEvents(res.events);
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    setSavingAccount(true);
    setSavedNotice(null);
    try {
      const updated = await mandliApi.updatePaymentAccount({
        provider: account.provider,
        bank_name: account.bank_name,
        account_masked: account.account_masked,
        upi_id: account.upi_id,
        soundbox_enabled: account.soundbox_enabled,
        soundbox_language: account.soundbox_language,
      });
      setAccount(updated);
      setSavedNotice("UPI Soundbox & bank link preferences saved.");
    } finally {
      setSavingAccount(false);
    }
  };

  const triggerIncomingPayment = async (provider: string, payerName: string, rupees: number) => {
    const res = await mandliApi.simulateUpiWebhook({
      provider,
      payer_name: payerName,
      payer_vpa: `${payerName.toLowerCase().replace(/\s+/g, "")}@upi`,
      amount_paise: Math.round(rupees * 100),
    });
    const ev = res.event;
    setLatestAnnouncement(ev.announcement_text);
    if (account?.soundbox_enabled) {
      playSuccessChime();
      await speakSmart(ev.announcement_text, account.soundbox_language || "en-IN", navigator.onLine);
    }
    await load();
  };

  const handleApply = async (eventId: string, applyAs: "sale" | "repayment" | "dismiss", customerId?: string) => {
    await mandliApi.applyPaymentEvent(eventId, applyAs, customerId);
    await load();
    onDataChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl md:text-2xl font-extrabold text-slate-900">UPI Soundbox &amp; Linked Bank</h2>
            <SimulatedBadge label="Partner Sandbox" />
          </div>
          <p className="text-sm text-slate-500">
            Enter your simple UPI ID from any payment app (PhonePe, GPay, Paytm, BHIM) — Mandli announces incoming payments aloud and logs them straight into your ledger.
          </p>
        </div>
      </div>

      {latestAnnouncement && (
        <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shrink-0">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                Mandli Smart Soundbox Announcement
              </div>
              <div className="text-base font-bold text-slate-900">{latestAnnouncement}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void speakSmart(latestAnnouncement, account?.soundbox_language || "en-IN", navigator.onLine)
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 border border-emerald-200 shrink-0"
          >
            <Volume2 className="h-4 w-4" /> Replay
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Linked Bank & Soundbox Config */}
        {account && (
          <form
            onSubmit={handleSaveAccount}
            className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Landmark className="h-5 w-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">Linked Settlement Account</h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> Connected
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">UPI Partner App</label>
                <select
                  value={account.provider}
                  onChange={(e) => setAccount({ ...account, provider: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold"
                >
                  <option value="PhonePe Business">PhonePe Business</option>
                  <option value="Google Pay for Business">Google Pay for Business</option>
                  <option value="Paytm for Business">Paytm for Business</option>
                  <option value="NPCI BHIM Merchant">NPCI BHIM Merchant</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Voice Alert Language</label>
                <select
                  value={account.soundbox_language}
                  onChange={(e) => setAccount({ ...account, soundbox_language: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold"
                >
                  <option value="en-IN">English</option>
                  <option value="hi-IN">हिन्दी (Hindi)</option>
                  <option value="te-IN">తెలుగు (Telugu)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Bank Name</label>
                <input
                  value={account.bank_name}
                  onChange={(e) => setAccount({ ...account, bank_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Account Ending</label>
                <input
                  value={account.account_masked}
                  onChange={(e) => setAccount({ ...account, account_masked: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1">Merchant UPI ID</label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 bg-slate-50">
                  <QrCode className="h-4 w-4 text-indigo-600 shrink-0" />
                  <input
                    value={account.upi_id}
                    onChange={(e) => setAccount({ ...account, upi_id: e.target.value })}
                    className="w-full bg-transparent text-sm font-bold text-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl bg-indigo-50 px-3.5 py-2.5 text-sm font-bold text-indigo-950 cursor-pointer">
              <span className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-indigo-600" />
                Auto-Speak Incoming UPI Payments
              </span>
              <input
                type="checkbox"
                checked={account.soundbox_enabled}
                onChange={(e) => setAccount({ ...account, soundbox_enabled: e.target.checked })}
                className="h-4 w-4 rounded text-indigo-600"
              />
            </label>

            {savedNotice && <div className="text-xs font-bold text-emerald-700">{savedNotice}</div>}

            <button
              type="submit"
              disabled={savingAccount}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
            >
              {savingAccount ? "Saving..." : "Save Soundbox Settings"}
            </button>
          </form>
        )}

        {/* Incoming Payment Simulator + Live Feed */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Test Incoming UPI Webhook (PhonePe / GPay / Paytm)
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { p: "PhonePe", name: "Ramesh", amt: 500 },
                { p: "Google Pay", name: "Suresh Reddy", amt: 450 },
                { p: "Paytm", name: "Walk-in Customer", amt: 240 },
              ].map((chip) => (
                <button
                  key={`${chip.p}-${chip.name}`}
                  type="button"
                  onClick={() => void triggerIncomingPayment(chip.p, chip.name, chip.amt)}
                  className="rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                >
                  + Simulate {chip.p}: ₹{chip.amt} ({chip.name})
                </button>
              ))}
            </div>

            <form
              className="grid grid-cols-1 gap-2 sm:grid-cols-4 pt-1"
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number.parseFloat(simAmount);
                if (Number.isFinite(amt) && amt > 0 && simPayer.trim()) {
                  void triggerIncomingPayment(simProvider, simPayer.trim(), amt);
                }
              }}
            >
              <select
                value={simProvider}
                onChange={(e) => setSimProvider(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
              >
                <option value="PhonePe">PhonePe</option>
                <option value="Google Pay">Google Pay</option>
                <option value="Paytm">Paytm</option>
                <option value="BHIM UPI">BHIM UPI</option>
              </select>
              <input
                value={simPayer}
                onChange={(e) => setSimPayer(e.target.value)}
                placeholder="Payer name"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.01"
                value={simAmount}
                onChange={(e) => setSimAmount(e.target.value)}
                placeholder="Amount ₹"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700"
              >
                Receive ₹
              </button>
            </form>
          </div>

          {/* Incoming Payment Events */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900">Incoming UPI Notifications ({events.length})</h3>
            <div className="space-y-3">
              {events.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-slate-900">{ev.payer_name}</span>
                        <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                          {ev.provider}
                        </span>
                        {ev.is_simulated && <SimulatedBadge label="Sandbox" />}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        UTR: {ev.utr_reference} · {formatDateTime(ev.received_at)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-black text-emerald-700">+{formatINR(ev.amount_paise)}</div>
                      <div className="text-[11px] font-bold uppercase text-slate-500">
                        {ev.status.replace(/_/g, " ")}
                      </div>
                    </div>
                  </div>

                  {ev.matched_customer_name && ev.matched_customer_outstanding_paise > 0 && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-900">
                      Matches customer <strong>{ev.matched_customer_name}</strong> (Udhaar balance:{" "}
                      {formatINR(ev.matched_customer_outstanding_paise)})
                    </div>
                  )}

                  {ev.status === "pending_review" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {ev.matched_customer_id && (
                        <button
                          type="button"
                          onClick={() => void handleApply(ev.id, "repayment", ev.matched_customer_id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Apply to {ev.matched_customer_name}&apos;s Udhaar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleApply(ev.id, "sale")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Record as UPI Sale
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleApply(ev.id, "dismiss")}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" /> Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
