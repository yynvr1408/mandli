import React, { useEffect, useState } from "react";
import {
  Volume2,
  CheckCircle2,
  QrCode,
  UserCheck,
  ShoppingBag,
  X,
  BellRing,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { getLanguagePack } from "../i18n/translations";
import type { LanguageLocale } from "../types/mandli";
import { formatDateTime, formatINR } from "../utils/format";
import { playSuccessChime } from "../voice/Earcons";
import { speakSmart } from "../voice/TtsService";

const STATUS_LABELS: Record<string, string> = {
  pending_review: "New Payment",
  recorded_repayment: "Applied to Udhaar",
  recorded_sale: "Saved as Sale",
  dismissed: "Dismissed",
};

export const PaymentsPage: React.FC<{
  refreshTrigger: number;
  uiLanguage: string;
  onDataChanged: () => void;
}> = ({ refreshTrigger, uiLanguage, onDataChanged }) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const fallbackVoiceLang: LanguageLocale = pack.voiceSupported
    ? (pack.locale as LanguageLocale)
    : pack.voiceLocaleFallback;

  const [account, setAccount] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [savingAccount, setSavingAccount] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);

  const [alertApp, setAlertApp] = useState("PhonePe");
  const [payerName, setPayerName] = useState("Ramesh");
  const [amountRupees, setAmountRupees] = useState("350");
  const [latestAnnouncement, setLatestAnnouncement] = useState<string | null>(null);

  const load = async (langOverride?: string) => {
    const res = await mandliApi.getPaymentsOverview(undefined, langOverride);
    setAccount(res.account);
    setEvents(res.events);
    if (latestAnnouncement && res.events.length > 0) {
      setLatestAnnouncement(res.events[0].announcement_text);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger]);

  const handleSoundboxLanguageSwitch = async (nextLang: string) => {
    if (!account) return;
    setAccount({ ...account, soundbox_language: nextLang });
    setTtsNotice(null);
    try {
      await mandliApi.updatePaymentAccount({
        provider: "All UPI Apps",
        bank_name: "",
        account_masked: "",
        upi_id: account.upi_id,
        soundbox_enabled: account.soundbox_enabled,
        soundbox_language: nextLang,
      });
      await load(nextLang);
    } catch {
      // keep local selection even if offline
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    setSavingAccount(true);
    setSavedNotice(null);
    try {
      const updated = await mandliApi.updatePaymentAccount({
        provider: "All UPI Apps",
        bank_name: "",
        account_masked: "",
        upi_id: account.upi_id,
        soundbox_enabled: account.soundbox_enabled,
        soundbox_language: account.soundbox_language,
      });
      setAccount(updated);
      await load(updated.soundbox_language);
      setSavedNotice("UPI Sound Outbox settings saved.");
    } finally {
      setSavingAccount(false);
    }
  };

  const speakAnnouncement = async (text: string, lang: string) => {
    const res = await speakSmart(text, lang, navigator.onLine);
    setTtsNotice(
      res.spoken ? null : "Voice audio unavailable in this browser — showing text alert above."
    );
  };

  const triggerIncomingPayment = async (provider: string, payer: string, rupees: number) => {
    const activeLang = account?.soundbox_language || fallbackVoiceLang;
    const res = await mandliApi.simulateUpiWebhook({
      provider,
      payer_name: payer,
      payer_vpa: `${payer.toLowerCase().replace(/\s+/g, "")}@upi`,
      amount_paise: Math.round(rupees * 100),
      language: activeLang,
    });
    const ev = res.event;
    setLatestAnnouncement(ev.announcement_text);
    if (account?.soundbox_enabled) {
      playSuccessChime();
      await speakAnnouncement(ev.announcement_text, activeLang);
    }
    await load(activeLang);
  };

  const handleApply = async (
    eventId: string,
    applyAs: "sale" | "repayment" | "dismiss",
    customerId?: string
  ) => {
    await mandliApi.applyPaymentEvent(eventId, applyAs, customerId);
    await load(account?.soundbox_language);
    onDataChanged();
  };

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div>
        <h2 className="text-xl md:text-2xl font-extrabold text-slate-900">{t.paymentsTitle}</h2>
        <p className="text-sm text-slate-500">{t.paymentsSubtitle}</p>
      </div>

      {latestAnnouncement && (
        <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shrink-0">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                Payment Received
              </div>
              <div className="text-base font-bold text-slate-900">{latestAnnouncement}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void speakAnnouncement(
                latestAnnouncement,
                account?.soundbox_language || fallbackVoiceLang
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 border border-emerald-200 shrink-0"
          >
            <Volume2 className="h-4 w-4" /> Replay
          </button>
        </div>
      )}

      {ttsNotice && (
        <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs text-slate-600">
          {ttsNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Simple Shop UPI ID Config */}
        {account && (
          <form
            onSubmit={handleSaveAccount}
            className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 self-start"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">{t.yourShopUpiId}</h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> Active
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {t.shopUpiLabel}
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2.5 bg-slate-50">
                  <QrCode className="h-4 w-4 text-indigo-600 shrink-0" />
                  <input
                    value={account.upi_id}
                    onChange={(e) => setAccount({ ...account, upi_id: e.target.value })}
                    placeholder="yourshop@ybl"
                    className="w-full bg-transparent text-base font-bold text-slate-900 focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Works with PhonePe, Google Pay, Paytm, BHIM, and all UPI apps
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  {t.speakerVoiceLanguage}
                </label>
                <select
                  value={account.soundbox_language}
                  onChange={(e) => void handleSoundboxLanguageSwitch(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-semibold"
                >
                  <option value="en-IN">English</option>
                  <option value="hi-IN">हिन्दी (Hindi)</option>
                  <option value="te-IN">తెలుగు (Telugu)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl bg-indigo-50 px-3.5 py-3 text-sm font-bold text-indigo-950 cursor-pointer">
              <span className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-indigo-600" />
                {t.speakIncomingAloud}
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
              {savingAccount ? "Saving..." : t.saveUpiSoundbox}
            </button>
          </form>
        )}

        {/* Incoming UPI Payments & Quick Voice Alert Check */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              {t.incomingPayments} ({events.length})
            </h3>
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
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{formatDateTime(ev.received_at)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-black text-emerald-700">+{formatINR(ev.amount_paise)}</div>
                      <div className="text-[11px] font-bold uppercase text-slate-500">
                        {STATUS_LABELS[ev.status] || ev.status.replace(/_/g, " ")}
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

          {/* Soundbox Speaker Check */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Volume2 className="h-4 w-4 text-indigo-600" />
              {t.testSoundboxAlert}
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
                  {chip.p}: ₹{chip.amt} ({chip.name})
                </button>
              ))}
            </div>

            <form
              className="grid grid-cols-1 gap-2 sm:grid-cols-4 pt-1"
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number.parseFloat(amountRupees);
                if (Number.isFinite(amt) && amt > 0 && payerName.trim()) {
                  void triggerIncomingPayment(alertApp, payerName.trim(), amt);
                }
              }}
            >
              <select
                value={alertApp}
                onChange={(e) => setAlertApp(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
              >
                <option value="PhonePe">PhonePe</option>
                <option value="Google Pay">Google Pay</option>
                <option value="Paytm">Paytm</option>
                <option value="BHIM UPI">BHIM UPI</option>
              </select>
              <input
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder="Customer name"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.01"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="Amount ₹"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700"
              >
                Check Alert
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
