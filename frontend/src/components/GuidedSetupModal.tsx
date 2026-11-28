import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  X,
  Volume2,
  Globe,
  Store,
  QrCode,
  Mic,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  MapPin,
  Phone,
} from "lucide-react";
import { DEFAULT_SHOP_ID, mandliApi } from "../api/client";
import { STATE_LANGUAGE_PRESETS, detectLanguageByGeolocation } from "../i18n/locationLanguage";
import { SCHEDULED_LANGUAGES, getLanguagePack } from "../i18n/translations";
import type { LanguageLocale } from "../types/mandli";
import { speakSmart, stopSpeaking } from "../voice/TtsService";

interface Props {
  open: boolean;
  uiLanguage: string;
  businessType: string;
  onSelectUiLanguage: (locale: string) => void;
  onConfigChanged: () => void;
  onClose: () => void;
}

const STEP_SCRIPTS: Record<
  number,
  Record<"en-IN" | "hi-IN" | "te-IN", { title: string; spoken: string; hint: string }>
> = {
  1: {
    "en-IN": {
      title: "Step 1: Choose Your Language",
      spoken:
        "Welcome to Mandli! Tap your language below. Voice speaking and audio feedback are ready in Telugu, Hindi, and English, and the screen works in all 23 Indian languages.",
      hint: "Tap a language card below. You can change it anytime from the top bar.",
    },
    "hi-IN": {
      title: "चरण 1: अपनी भाषा चुनें",
      spoken:
        "मंडीली में आपका स्वागत है! नीचे अपनी भाषा चुनें। बोलकर काम करने की सुविधा तेलुगु, हिन्दी और अंग्रेज़ी में तैयार है, और स्क्रीन सभी 23 भारतीय भाषाओं में दिखती है।",
      hint: "नीचे अपनी भाषा दबाएं। आप इसे कभी भी ऊपर से बदल सकते हैं।",
    },
    "te-IN": {
      title: "దశ 1: మీ భాషను ఎంచుకోండి",
      spoken:
        "మండ్లీకి స్వాగతం! కింద మీ భాషను ఎంచుకోండి. మాట్లాడి పని చేయడం తెలుగు, హిందీ మరియు ఇంగ్లీష్‌లో సిద్ధంగా ఉంది, అలాగే స్క్రీన్ మొత్తం 23 భారతీయ భాషల్లో కనిపిస్తుంది.",
      hint: "కింద మీ భాషపై నొక్కండి. ఎప్పుడైనా పైనుండి మార్చుకోవచ్చు.",
    },
  },
  2: {
    "en-IN": {
      title: "Step 2: Choose Your Shop Type",
      spoken:
        "What kind of business do you run? Tap Kirana General Store for groceries and rice, or Tailoring Shop for stitching orders and cloth.",
      hint: "Mandli automatically adjusts item names and units like kg, bags, or meters.",
    },
    "hi-IN": {
      title: "चरण 2: अपनी दुकान का प्रकार चुनें",
      spoken:
        "आप किस तरह की दुकान चलाते हैं? राशन और किराने के लिए किराना स्टोर चुनें, या सिलाई के काम के लिए टेलरिंग शॉप चुनें।",
      hint: "मंडीली अपने आप किलो, बोरी या मीटर जैसी इकाइयाँ सेट कर लेगा।",
    },
    "te-IN": {
      title: "దశ 2: మీ దుకాణం రకాన్ని ఎంచుకోండి",
      spoken:
        "మీరు ఏ రకమైన వ్యాపారం చేస్తున్నారు? కిరాణా సరుకుల కోసం కిరాణా స్టోర్, లేదా కుట్టు పని కోసం టైలరింగ్ షాప్ ఎంచుకోండి.",
      hint: "మండ్లీ దానంతట అదే కిలోలు, బస్తాలు లేదా మీటర్లు వంటి యూనిట్లను సిద్ధం చేస్తుంది.",
    },
  },
  3: {
    "en-IN": {
      title: "Step 3: Optional UPI Soundbox Alert",
      spoken:
        "Do you receive PhonePe, Google Pay, or Paytm payments? Enter your shop UPI ID so Mandli announces payments aloud automatically, or tap Next to skip.",
      hint: "No extra hardware soundbox needed—Mandli speaks incoming payments and matches customer Udhaar.",
    },
    "hi-IN": {
      title: "चरण 3: वैकल्पिक UPI साउंडबॉक्स अलर्ट",
      spoken:
        "क्या आप PhonePe, Google Pay या Paytm से पैसे लेते हैं? अपनी दुकान की UPI ID डालें ताकि मंडीली पेमेंट आने पर बोलकर बताए, या आगे बढ़ें।",
      hint: "अलग साउंडबॉक्स मशीन की ज़रूरत नहीं—पेमेंट आते ही आवाज़ आएगी और उधार से जुड़ेगी।",
    },
    "te-IN": {
      title: "దశ 3: ఐచ్ఛిక UPI సౌండ్‌బాక్స్ అలర్ట్",
      spoken:
        "మీరు PhonePe, Google Pay లేదా Paytm ద్వారా డబ్బు తీసుకుంటారా? మీ దుకాణం UPI ID ఇస్తే డబ్బు వచ్చిన వెంటనే మండ్లీ గట్టిగా చెబుతుంది, లేదా ముందుకు వెళ్లండి.",
      hint: "ప్రత్యేక సౌండ్‌బాక్స్ అవసరం లేదు—వచ్చిన డబ్బును వెంటనే వినిపించి బాకీలో జమ చేయవచ్చు.",
    },
  },
  4: {
    "en-IN": {
      title: "Step 4: Ready! Try Speaking Your First Entry",
      spoken:
        "Setup is complete! Tap Open Voice Counter below and try speaking: Ramesh took 850 rupees of groceries on credit. Mandli will read it back and ask before saving.",
      hint: "Mandli always reads your entry aloud before saving to your shop ledger.",
    },
    "hi-IN": {
      title: "चरण 4: तैयार हैं! पहली एंट्री बोलकर देखें",
      spoken:
        "सेटअप पूरा हो गया! नीचे वॉइस काउंटर खोलें दबाएं और बोलें: रमेश ने 850 रुपये का सामान उधार लिया। मंडीली सेव करने से पहले आपसे कन्फर्म पूछेगा।",
      hint: "मंडीली हर एंट्री सेव करने से पहले आपको बोलकर सुनाता है।",
    },
    "te-IN": {
      title: "దశ 4: సిద్ధం! మొదటి ఎంట్రీ మాట్లాడి చూడండి",
      spoken:
        "సెటప్ పూర్తయింది! కింద వాయిస్ కౌంటర్ తెరవండి నొక్కి ఇలా మాట్లాడండి: రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను. సేవ్ చేసే ముందు మండ్లీ మీ అనుమతి అడుగుతుంది.",
      hint: "ప్రతి ఎంట్రీని సేవ్ చేసే ముందు మండ్లీ మీకు వినిపిస్తుంది.",
    },
  },
};

export const GuidedSetupModal: React.FC<Props> = ({
  open,
  uiLanguage,
  businessType,
  onSelectUiLanguage,
  onConfigChanged,
  onClose,
}) => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [upiId, setUpiId] = useState("srilakshmi.kirana@ybl");
  const [soundboxOn, setSoundboxOn] = useState(true);
  const [voiceActive, setVoiceActive] = useState(true);
  const [locNotice, setLocNotice] = useState<string | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [otpVerified, setOtpVerified] = useState(false);

  const handleSendOtp = async () => {
    setOtpNotice(null);
    try {
      const res = await mandliApi.requestPhoneOtp(phoneInput.trim());
      setChallengeId(res.challenge_id);
      setOtpInput(res.demo_otp_preview);
      setOtpNotice(`OTP ready for ${res.phone_e164}. Tap Verify below.`);
    } catch (err) {
      setOtpNotice(err instanceof Error ? err.message : "Enter a 10-digit mobile number.");
    }
  };

  const handleVerifyOtp = async () => {
    if (!challengeId) return;
    setOtpNotice(null);
    try {
      const res = await mandliApi.verifyPhoneOtp(challengeId, otpInput.trim());
      setOtpVerified(res.authenticated);
      setOtpNotice(`Mobile verified: ${res.phone_e164}`);
    } catch (err) {
      setOtpNotice(err instanceof Error ? err.message : "Could not verify OTP.");
    }
  };

  const handleDetectLocation = async () => {
    setLocBusy(true);
    setLocNotice(null);
    try {
      const detected = await detectLanguageByGeolocation();
      onSelectUiLanguage(detected.locale);
      const matchedPack = getLanguagePack(detected.locale);
      setLocNotice(`Detected region: ${detected.regionName} → switched to ${matchedPack.nativeName}`);
    } catch (err) {
      setLocNotice(err instanceof Error ? err.message : "Could not detect location.");
    } finally {
      setLocBusy(false);
    }
  };

  const pack = getLanguagePack(uiLanguage);
  const guideLang: LanguageLocale = pack.voiceSupported
    ? (pack.locale as LanguageLocale)
    : pack.voiceLocaleFallback;
  const currentStep = STEP_SCRIPTS[step][guideLang];

  useEffect(() => {
    if (!open) {
      stopSpeaking();
      return;
    }
    if (voiceActive) {
      void speakSmart(currentStep.spoken, guideLang, navigator.onLine);
    }
    return () => {
      stopSpeaking();
    };
  }, [open, step, guideLang, voiceActive, currentStep.spoken]);

  useEffect(() => {
    if (open) {
      mandliApi
        .getPaymentsOverview()
        .then((res) => {
          if (res.account?.upi_id) setUpiId(res.account.upi_id);
          if (typeof res.account?.soundbox_enabled === "boolean") {
            setSoundboxOn(res.account.soundbox_enabled);
          }
        })
        .catch(() => {});
    }
  }, [open]);

  if (!open) return null;

  const chooseStoreType = async (newType: string) => {
    try {
      await mandliApi.updateShopConfig(DEFAULT_SHOP_ID, newType, uiLanguage);
      onConfigChanged();
    } catch {
      // ignore offline
    }
  };

  const saveUpiAndNext = async () => {
    try {
      await mandliApi.updatePaymentAccount({
        provider: "All UPI Apps",
        bank_name: "",
        account_masked: "",
        upi_id: upiId.trim() || "srilakshmi.kirana@ybl",
        soundbox_enabled: soundboxOn,
        soundbox_language: guideLang,
      });
    } catch {
      // ignore offline
    }
    setStep(4);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div
        dir={pack.direction}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl space-y-5"
      >
        {/* Top Progress & Controls */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                Guided Voice + Text Setup · {step} of 4
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">{currentStep.title}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void speakSmart(currentStep.spoken, guideLang, navigator.onLine)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
            >
              <Volume2 className="h-4 w-4" /> Hear Again
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
              className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
              aria-label="Close Guided Setup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Simultaneous Voice Transcript Box (Large Readable Text) */}
        <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/70 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
            <span className="flex items-center gap-1.5">
              <Volume2 className="h-3.5 w-3.5" /> Spoken Guide ({guideLang})
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600 normal-case">
              <input
                type="checkbox"
                checked={voiceActive}
                onChange={(e) => setVoiceActive(e.target.checked)}
                className="rounded text-indigo-600"
              />
              Auto-speak steps
            </label>
          </div>
          <p className="text-base font-bold text-slate-900 leading-relaxed">{currentStep.spoken}</p>
          <p className="text-xs text-slate-600">{currentStep.hint}</p>
        </div>

        {/* Step Content */}
        {step === 1 && (
          <div className="space-y-3">
            {/* Location Auto-Detection Bar */}
            <div className="rounded-2xl border border-indigo-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <MapPin className="h-4 w-4 text-indigo-600 shrink-0" />
                  <span>Auto-select language from your shop&apos;s location</span>
                </div>
                <button
                  type="button"
                  disabled={locBusy}
                  onClick={() => void handleDetectLocation()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {locBusy ? "Detecting..." : "Use My Location"}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">Or tap state:</span>
                {STATE_LANGUAGE_PRESETS.slice(0, 6).map((preset) => (
                  <button
                    key={preset.state}
                    type="button"
                    onClick={() => {
                      onSelectUiLanguage(preset.locale);
                      const matched = getLanguagePack(preset.locale);
                      setLocNotice(`${preset.state} → ${matched.nativeName}`);
                    }}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-400"
                  >
                    {preset.state.split("/")[0].trim()}
                  </button>
                ))}
              </div>
              {locNotice && <div className="text-xs font-bold text-emerald-700">{locNotice}</div>}
            </div>

            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <Mic className="h-3.5 w-3.5" /> Voice + Interface Active:
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {SCHEDULED_LANGUAGES.filter((l) => l.voiceSupported).map((lang) => (
                <button
                  key={lang.locale}
                  type="button"
                  onClick={() => onSelectUiLanguage(lang.locale)}
                  className={`rounded-2xl border p-3.5 text-left transition-all ${
                    uiLanguage === lang.locale
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-md"
                      : "border-emerald-200 bg-emerald-50/50 text-slate-900 hover:border-indigo-400"
                  }`}
                >
                  <div className="text-base font-extrabold">{lang.nativeName}</div>
                  <div className={`text-xs ${uiLanguage === lang.locale ? "text-indigo-100" : "text-slate-500"}`}>
                    {lang.name}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 pt-1">
              <Globe className="h-3.5 w-3.5" /> More Languages:
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 max-h-44 overflow-y-auto pr-1">
              {SCHEDULED_LANGUAGES.filter((l) => !l.voiceSupported).map((lang) => (
                <button
                  key={lang.locale}
                  type="button"
                  dir={lang.direction}
                  onClick={() => onSelectUiLanguage(lang.locale)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                    uiLanguage === lang.locale
                      ? "border-indigo-600 bg-indigo-600 text-white font-bold"
                      : "border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300"
                  }`}
                >
                  <div className="font-extrabold truncate">{lang.nativeName}</div>
                  <div className={`text-[10px] truncate ${uiLanguage === lang.locale ? "text-indigo-100" : "text-slate-500"}`}>
                    {lang.name}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                {
                  type: "kirana",
                  title: "Kirana & General Store",
                  desc: "Rice, oil, sugar, biscuits, daily groceries & Udhaar",
                },
                {
                  type: "tailor",
                  title: "Tailoring & Boutique Shop",
                  desc: "Blouse/shirt stitching, alterations, cloth & meters",
                },
              ].map((s) => (
                <button
                  key={s.type}
                  type="button"
                  onClick={() => void chooseStoreType(s.type)}
                  className={`rounded-2xl border-2 p-5 text-left transition-all ${
                    businessType === s.type
                      ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-100"
                      : "border-slate-200 hover:border-indigo-300"
                  }`}
                >
                  <Store className="h-7 w-7 text-indigo-600 mb-2" />
                  <div className="text-base font-extrabold text-slate-900">{s.title}</div>
                  <div className="mt-1 text-xs text-slate-600">{s.desc}</div>
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Phone className="h-4 w-4 text-indigo-600" />
                  <span>Protect Ledger with Mobile Number + OTP (Optional)</span>
                </div>
                {otpVerified && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    Verified ✓
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="+91 98480 12345"
                  className="flex-1 min-w-[160px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                />
                <button
                  type="button"
                  onClick={() => void handleSendOtp()}
                  className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Get OTP
                </button>
                {challengeId && !otpVerified && (
                  <>
                    <input
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      placeholder="6-digit OTP"
                      className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-center"
                    />
                    <button
                      type="button"
                      onClick={() => void handleVerifyOtp()}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Verify OTP
                    </button>
                  </>
                )}
              </div>
              {otpNotice && <div className="text-xs font-semibold text-indigo-700">{otpNotice}</div>}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <QrCode className="h-5 w-5 text-indigo-600" />
              Your Shop UPI ID (PhonePe / GPay / Paytm)
            </div>
            <input
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="yourshop@ybl"
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
            />
            <label className="flex items-center justify-between rounded-xl bg-white border border-slate-200 px-4 py-3 text-sm font-bold text-slate-800 cursor-pointer">
              <span>Speak incoming UPI payments aloud</span>
              <input
                type="checkbox"
                checked={soundboxOn}
                onChange={(e) => setSoundboxOn(e.target.checked)}
                className="h-4 w-4 rounded text-indigo-600"
              />
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-3">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <div className="text-lg font-extrabold text-slate-900">
              Your Mandli Shop Assistant Is Ready!
            </div>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Tap below to open the Zero-Reading Voice Counter and record your first sale or Udhaar simply by speaking.
            </p>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onClose();
                navigate("/simple");
              }}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-base font-extrabold text-white shadow-md hover:bg-indigo-700"
            >
              <Mic className="h-5 w-5" />
              Open Voice Counter Now
            </button>
          </div>
        )}

        {/* Footer Navigation */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 3) {
                  void saveUpiAndNext();
                } else {
                  setStep((s) => Math.min(4, s + 1));
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
            >
              Next <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
