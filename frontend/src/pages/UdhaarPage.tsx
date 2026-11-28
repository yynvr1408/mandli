import React, { useEffect, useState } from "react";
import { MessageSquarePlus, Check, X, Copy, Volume2, Download } from "lucide-react";
import { mandliApi } from "../api/client";
import { getLanguagePack } from "../i18n/translations";
import type { CustomerBalance, LanguageLocale, Reminder } from "../types/mandli";
import { formatDateTime, formatINR } from "../utils/format";
import { speakSmart } from "../voice/TtsService";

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

  const [debtors, setDebtors] = useState<CustomerBalance[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [remLang, setRemLang] = useState<LanguageLocale>(fallbackVoice);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    setRemLang(fallbackVoice);
  }, [fallbackVoice]);

  const load = async () => {
    const [d, r] = await Promise.all([mandliApi.getDebtors(), mandliApi.getReminders()]);
    setDebtors(d);
    setReminders(r);
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  const createDraft = async (customerId: string) => {
    await mandliApi.createReminder(customerId, remLang);
    await load();
    onDataChanged();
  };

  const approve = async (id: string) => {
    await mandliApi.approveReminder(id);
    await load();
    onDataChanged();
  };

  const cancel = async (id: string) => {
    await mandliApi.cancelReminder(id);
    await load();
    onDataChanged();
  };

  const copyDraft = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors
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
      setTtsNotice("Voice audio unavailable on this browser — reminder text is ready to copy below.");
    }
  };

  const totalUdhaar = debtors.reduce((acc, d) => acc + d.outstanding_paise, 0);

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">{t.udhaarTitle}</h2>
          <p className="text-xs text-slate-500">{t.udhaarSubtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Draft Language:</span>
          <select
            value={remLang}
            onChange={(e) => setRemLang(e.target.value as LanguageLocale)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
          >
            <option value="en-IN">English</option>
            <option value="hi-IN">हिन्दी</option>
            <option value="te-IN">తెలుగు</option>
          </select>
        </div>
      </div>

      {ttsNotice && (
        <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs text-slate-600">
          {ttsNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Ranked Debtors */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Pending Balances</h3>
            <span className="text-sm font-extrabold text-amber-700">Total: {formatINR(totalUdhaar)}</span>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {debtors.map((d, index) => (
              <div key={d.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                      {index + 1}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900">{d.name}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Oldest unpaid: {formatDateTime(d.oldest_unpaid_at)}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-base font-extrabold text-amber-700">{formatINR(d.outstanding_paise)}</div>
                    <div className="text-[11px] text-slate-400">Paid: {formatINR(d.total_repaid_paise)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => createDraft(d.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" /> {t.draftReminder}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reminders Queue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Prepared Reminder Drafts ({reminders.length})</h3>
          </div>

          <div className="mt-3 space-y-3">
            {reminders.map((rem) => (
              <div key={rem.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{rem.customer_name}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        rem.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : rem.status === "cancelled"
                            ? "bg-slate-200 text-slate-600"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {rem.status === "approved" ? "Ready to Share" : rem.status}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-600">{formatINR(rem.outstanding_paise)}</span>
                </div>

                <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800">
                  {rem.draft_text}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>{rem.status === "approved" ? "Tap Copy or Play Voice to share with customer." : "Review message before approving."}</span>
                  <div className="flex items-center gap-2">
                    {rem.status === "draft" && (
                      <>
                        <button
                          type="button"
                          onClick={() => approve(rem.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> {t.approve}
                        </button>
                        <button
                          type="button"
                          onClick={() => cancel(rem.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <X className="h-3.5 w-3.5" /> {t.cancel}
                        </button>
                      </>
                    )}
                    {rem.status === "approved" && (
                      <>
                        <button
                          type="button"
                          onClick={() => void playVoiceReminder(rem)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          {t.playVoiceNote}
                        </button>
                        {audioUrls[rem.id] && (
                          <a
                            href={audioUrls[rem.id]}
                            download={`mandli-reminder-${rem.customer_name}.mp3`}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Audio
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => copyDraft(rem.id, rem.draft_text)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {copiedId === rem.id ? "Copied!" : "Copy Text Manually"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
