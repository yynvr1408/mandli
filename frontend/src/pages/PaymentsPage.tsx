import React, { useEffect, useMemo, useState } from "react";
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
import { LoadErrorBanner } from "../components/LoadErrorBanner";
import { getLanguagePack } from "../i18n/translations";
import type { LanguageLocale } from "../types/mandli";
import { formatDateTime, formatINR } from "../utils/format";
import { playSuccessChime } from "../voice/Earcons";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildPaymentsIntention } from "../voice/intentionBuilders";
import { speakSmart } from "../voice/TtsService";

export const PaymentsPage: React.FC<{
  refreshTrigger: number;
  uiLanguage: string;
  onDataChanged: () => void;
}> = ({ refreshTrigger, uiLanguage, onDataChanged }) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const paymentsSubtitle = pack.voiceSupported
    ? t.paymentsSubtitle
    : "Demo sample alerts only; a live UPI provider is not connected.";
  const verifiedVolumeLabel = pack.voiceSupported ? t.verifiedVolume : "Live verified volume";
  const fallbackVoiceLang: LanguageLocale = pack.voiceSupported
    ? (pack.locale as LanguageLocale)
    : pack.voiceLocaleFallback;
  const { publishIntention } = useIntentionGuide();

  const statusLabels: Record<string, string> = {
    pending_review: t.newPaymentStatus,
    recorded_repayment: t.recordedRepaymentStatus,
    recorded_sale: t.recordedSaleStatus,
    dismissed: t.dismissedStatus,
  };

  const [account, setAccount] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending_review" | "matched">("all");
  const [savingAccount, setSavingAccount] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [alertApp, setAlertApp] = useState("PhonePe");
  const [payerName, setPayerName] = useState("Ramesh");
  const [amountRupees, setAmountRupees] = useState("350");
  const [latestAnnouncement, setLatestAnnouncement] = useState<string | null>(null);

  const load = async (langOverride?: string) => {
    setLoadError(null);
    try {
      const res = await mandliApi.getPaymentsOverview(undefined, langOverride);
      setAccount(res.account);
      setEvents(res.events);
      if (latestAnnouncement && res.events.length > 0) {
        setLatestAnnouncement(res.events[0].announcement_text);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load UPI payments.");
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger]);

  useEffect(() => {
    if (!account) return;
    const activeVoice = account.soundbox_language || fallbackVoiceLang;
    const { intentionLabel, displayText, spokenText } = buildPaymentsIntention(
      activeVoice,
      events,
      uiLanguage
    );
    const pendingCount = events.filter((e) => e.status === "pending_review").length;
    publishIntention({
      route: "/payments",
      signature: `${events.length}-${pendingCount}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: activeVoice,
    });
  }, [account, events, fallbackVoiceLang, uiLanguage, publishIntention]);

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
    setLoadError(null);
    const activeLang = account?.soundbox_language || fallbackVoiceLang;
    try {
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
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not simulate UPI payment.");
    }
  };

  const handleApply = async (
    eventId: string,
    applyAs: "sale" | "repayment" | "dismiss",
    customerId?: string
  ) => {
    setLoadError(null);
    try {
      await mandliApi.applyPaymentEvent(eventId, applyAs, customerId);
      await load(account?.soundbox_language);
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not apply payment.");
    }
  };

  const stats = useMemo(() => {
    let volumePaise = 0;
    let udhaarMatched = 0;
    let pendingCount = 0;
    for (const ev of events) {
      if (ev.status !== "dismissed" && ev.is_simulated !== true) volumePaise += Number(ev.amount_paise || 0);
      if (ev.status === "recorded_repayment") udhaarMatched += 1;
      if (ev.status === "pending_review") pendingCount += 1;
    }
    return { total: events.length, volumePaise, udhaarMatched, pendingCount };
  }, [events]);

  const visibleEvents = useMemo(() => {
    if (statusFilter === "pending_review") {
      return events.filter((ev) => ev.status === "pending_review");
    }
    if (statusFilter === "matched") {
      return events.filter((ev) => ev.status === "recorded_repayment" || ev.status === "recorded_sale");
    }
    return events;
  }, [events, statusFilter]);

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div>
        <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
          {t.paymentsTitle}
        </h1>
        <p className="text-sm text-on-surface-variant">{paymentsSubtitle}</p>
        <p className="mt-1 text-xs font-semibold text-tertiary">
          {uiLanguage.startsWith("te")
            ? "ఇది నమూనా డెమో మాత్రమే. నిజమైన UPI బ్యాంక్ ఫీడ్ ఇంకా కనెక్ట్ కాలేదు."
            : uiLanguage.startsWith("hi")
              ? "यह नमूना डेमो है। वास्तविक UPI बैंक फ़ीड अभी जुड़ी नहीं है।"
              : "Demo only: this sample feed is not connected to real UPI payments."}
        </p>
      </div>

      <LoadErrorBanner message={loadError} retryLabel={t.retryAction} onRetry={() => void load()} />

      {/* Live Stats Strip */}
      <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
        <div className="rounded-xl border border-outline-variant bg-surface-lowest p-4 shadow-sm">
          <div className="text-xs font-bold text-on-surface-variant">{t.totalPaymentAlerts}</div>
          <div className="mt-1 text-2xl font-display font-extrabold text-on-surface tabular-nums">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-outline-variant bg-surface-lowest p-4 shadow-sm">
          <div className="text-xs font-bold text-on-surface-variant">{verifiedVolumeLabel}</div>
          <div className="mt-1 text-2xl font-display font-extrabold text-primary tabular-nums">
            {formatINR(stats.volumePaise)}
          </div>
        </div>
        <div className="rounded-xl border border-outline-variant bg-surface-lowest p-4 shadow-sm">
          <div className="text-xs font-bold text-on-surface-variant">{t.appliedToUdhaar}</div>
          <div className="mt-1 text-2xl font-display font-extrabold text-secondary tabular-nums">
            {stats.udhaarMatched}
          </div>
        </div>
        <div className="rounded-2xl border border-udhaar/30 bg-tertiary-fixed/40 p-4 shadow-sm">
          <div className="text-xs font-bold text-tertiary">{t.awaitingMatch}</div>
          <div className="mt-1 text-2xl font-display font-extrabold text-tertiary-container tabular-nums">
            {stats.pendingCount}
          </div>
        </div>
      </div>

      {latestAnnouncement && (
        <div className="rounded-2xl border-2 border-secondary bg-secondary-container/45 p-4 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white shrink-0">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-primary">
                Payment Received
              </div>
              <div className="text-base font-bold text-on-surface">{latestAnnouncement}</div>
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-surface-lowest px-3.5 py-2 text-xs font-bold text-primary border border-outline-variant shrink-0"
          >
            <Volume2 className="h-4 w-4" /> Replay
          </button>
        </div>
      )}

      {ttsNotice && (
        <div className="rounded-xl border border-outline-variant bg-surface-low px-4 py-2 text-xs text-on-surface-variant">
          {ttsNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Simple Shop UPI ID Config (Zero bank detail clutter) */}
        {account && (
          <form
            onSubmit={handleSaveAccount}
            className="lg:col-span-5 rounded-xl border border-outline-variant bg-surface-lowest p-5 shadow-sm space-y-4 self-start"
          >
            <div className="flex items-center justify-between border-b border-outline-variant/40 pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-primary" />
                <h2 className="text-base font-display font-extrabold text-on-surface">
                  {t.yourShopUpiId}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-bold text-primary">
                <CheckCircle2 className="h-3.5 w-3.5" /> Active
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-on-surface-variant mb-1">
                  {t.shopUpiLabel}
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-outline-variant px-3 py-2.5 bg-surface-low">
                  <QrCode className="h-4 w-4 text-primary shrink-0" />
                  <input
                    value={account.upi_id}
                    onChange={(e) => setAccount({ ...account, upi_id: e.target.value })}
                    placeholder="yourshop@ybl"
                    className="w-full bg-transparent text-base font-bold text-on-surface focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-on-surface-variant">
                  Works with PhonePe, Google Pay, Paytm, BHIM, and all UPI apps
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-on-surface-variant mb-1">
                  {t.speakerVoiceLanguage}
                </label>
                <select
                  value={account.soundbox_language}
                  onChange={(e) => void handleSoundboxLanguageSwitch(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm font-bold text-on-surface"
                >
                  <option value="en-IN">English</option>
                  <option value="hi-IN">हिन्दी (Hindi)</option>
                  <option value="te-IN">తెలుగు (Telugu)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-2xl bg-surface-container px-3.5 py-3 text-sm font-bold text-primary cursor-pointer">
              <span className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-primary" />
                {t.speakIncomingAloud}
              </span>
              <input
                type="checkbox"
                checked={account.soundbox_enabled}
                onChange={(e) => setAccount({ ...account, soundbox_enabled: e.target.checked })}
                className="h-4 w-4 rounded text-primary focus:ring-primary"
              />
            </label>

            {savedNotice && <div className="text-xs font-bold text-secondary">{savedNotice}</div>}

            <button
              type="submit"
              disabled={savingAccount}
              className="w-full rounded-xl bg-primary py-3 text-sm font-bold text-white hover:bg-primary-container transition-colors"
            >
              {savingAccount ? "Saving..." : t.saveUpiSoundbox}
            </button>
          </form>
        )}

        {/* Incoming UPI Payments & Quick Voice Alert Check */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-outline-variant bg-surface-lowest p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-display font-extrabold text-on-surface">
                {t.incomingPayments} ({visibleEvents.length})
              </h2>
              <div className="flex items-center gap-1.5">
                {[
                  { key: "all", label: t.all },
                  { key: "pending_review", label: t.awaitingMatch },
                  { key: "matched", label: t.synced },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key as any)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                      statusFilter === tab.key
                        ? "bg-primary text-white"
                        : "bg-surface-low text-on-surface-variant hover:bg-surface-container"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {visibleEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-outline-variant bg-surface-low p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-on-surface">{ev.payer_name}</span>
                        <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-bold text-primary">
                          {ev.provider}
                        </span>
                        {ev.is_simulated === true && (
                          <span className="rounded-full bg-tertiary-fixed px-2.5 py-0.5 text-[11px] font-bold text-tertiary">
                            SIMULATED
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        {formatDateTime(ev.received_at)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-display font-extrabold text-primary tabular-nums">
                        +{formatINR(ev.amount_paise)}
                      </div>
                      <div className="text-[11px] font-bold uppercase text-on-surface-variant">
                        {statusLabels[ev.status] || ev.status.replace(/_/g, " ")}
                      </div>
                    </div>
                  </div>

                  {ev.matched_customer_name && ev.matched_customer_outstanding_paise > 0 && (
                    <div className="rounded-xl bg-tertiary-fixed/70 border border-udhaar/30 px-3 py-1.5 text-xs font-semibold text-tertiary">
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
                          className="inline-flex items-center gap-1.5 rounded-xl bg-secondary px-3.5 py-2 text-xs font-bold text-white hover:opacity-95"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Apply to {ev.matched_customer_name}&apos;s Udhaar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleApply(ev.id, "sale")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white hover:bg-primary-container"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Record as UPI Sale
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleApply(ev.id, "dismiss")}
                        className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-lowest px-3 py-2 text-xs font-semibold text-on-surface-variant"
                      >
                        <X className="h-3.5 w-3.5" /> Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {visibleEvents.length === 0 && (
                <div className="py-6 text-center text-xs text-on-surface-variant">
                  No UPI payment alerts in this view yet.
                </div>
              )}
            </div>
          </div>

          {/* Soundbox Speaker Check */}
          <div className="rounded-xl border border-outline-variant bg-surface-lowest p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-sm font-display font-extrabold text-on-surface">
              <Volume2 className="h-4 w-4 text-primary" />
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
                  className="rounded-full border border-outline-variant/70 bg-surface-container px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-surface-high transition-colors"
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
                className="rounded-xl border border-outline-variant bg-surface-low px-3 py-2 text-sm font-bold text-on-surface"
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
                className="rounded-xl border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
              />
              <input
                type="number"
                step="0.01"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="Amount ₹"
                className="rounded-xl border border-outline-variant bg-surface-low px-3 py-2 text-sm font-bold text-on-surface tabular-nums"
              />
              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-container"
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
