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
  SlidersHorizontal,
  MapPin,
  Phone,
} from "lucide-react";
import { getActiveShopId, mandliApi } from "../api/client";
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
      hint: "Tap a language card below or use location auto-detect.",
    },
    "hi-IN": {
      title: "चरण 1: अपनी भाषा चुनें",
      spoken:
        "मंडली में आपका स्वागत है! नीचे अपनी भाषा चुनें। बोलकर काम करने की सुविधा तेलुगु, हिन्दी और अंग्रेज़ी में तैयार है, और स्क्रीन सभी 23 भारतीय भाषाओं में दिखती है।",
      hint: "नीचे अपनी भाषा दबाएं या लोकेशन से चुनें।",
    },
    "te-IN": {
      title: "దశ 1: మీ భాషను ఎంచుకోండి",
      spoken:
        "మండ్లీకి స్వాగతం! కింద మీ భాషను ఎంచుకోండి. మాట్లాడి పని చేయడం తెలుగు, హిందీ మరియు ఇంగ్లీష్‌లో సిద్ధంగా ఉంది, అలాగే స్క్రీన్ మొత్తం 23 భారతీయ భాషల్లో కనిపిస్తుంది.",
      hint: "కింద మీ భాషపై నొక్కండి లేదా లొకేషన్ ఉపయోగించండి.",
    },
  },
  2: {
    "en-IN": {
      title: "Step 2: Shop Type & Mobile OTP",
      spoken:
        "What kind of business do you run? Tap Kirana General Store for groceries and rice, or Tailoring Shop for stitching orders and cloth.",
      hint: "Optionally verify your phone number via OTP to protect your khata.",
    },
    "hi-IN": {
      title: "चरण 2: दुकान का प्रकार और मोबाइल OTP",
      spoken:
        "आप किस तरह की दुकान चलाते हैं? राशन और किराने के लिए किराना स्टोर चुनें, या सिलाई के काम के लिए टेलरिंग शॉप चुनें।",
      hint: "सुरक्षा के लिए अपना मोबाइल नंबर OTP से जोड़ें।",
    },
    "te-IN": {
      title: "దశ 2: దుకాణం రకం మరియు మొబైల్ OTP",
      spoken:
        "మీరు ఏ రకమైన వ్యాపారం చేస్తున్నారు? కిరాణా సరుకుల కోసం కిరాణా స్టోర్, లేదా కుట్టు పని కోసం టైలరింగ్ షాప్ ఎంచుకోండి.",
      hint: "మీ ఖాతా భద్రత కోసం మొబైల్ నంబర్ OTP తో ధృవీకరించండి.",
    },
  },
  3: {
    "en-IN": {
      title: "Step 3: Optional UPI Alert Demo",
      spoken:
        "You can save your shop UPI ID and try a sample payment alert. Live payment alerts need a verified provider connection, which is not configured in this prototype.",
      hint: "Sample alerts can be reviewed and applied to a demo ledger. No real UPI payment feed is connected yet.",
    },
    "hi-IN": {
      title: "चरण 3: वैकल्पिक UPI साउंडबॉक्स अलर्ट",
      spoken:
        "अपनी दुकान की UPI ID सेव करें और नमूना पेमेंट अलर्ट आज़माएँ। असली पेमेंट अलर्ट के लिए सत्यापित सेवा कनेक्शन चाहिए, जो इस प्रोटोटाइप में अभी उपलब्ध नहीं है।",
      hint: "नमूना अलर्ट डेमो खाते में दिखते हैं। वास्तविक UPI फ़ीड अभी जुड़ी नहीं है।",
    },
    "te-IN": {
      title: "దశ 3: ఐచ్ఛిక UPI సౌండ్‌బాక్స్ అలర్ట్",
      spoken:
        "మీ దుకాణం UPI ID భద్రపరచి నమూనా చెల్లింపు అలర్ట్‌ను ప్రయత్నించండి. నిజమైన చెల్లింపుల అలర్ట్‌లకు ధృవీకరించిన ప్రొవైడర్ కనెక్షన్ అవసరం; ఈ నమూనాలో అది లేదు.",
      hint: "నమూనా అలర్ట్‌లు డెమో ఖాతాలో కనిపిస్తాయి. నిజమైన UPI ఫీడ్ ఇంకా కనెక్ట్ కాలేదు.",
    },
  },
  4: {
    "en-IN": {
      title: "Step 4: Practice Speaking Your First Entry",
      spoken:
        "Setup is complete! Tap Open Voice Counter below and try speaking: Ramesh took 850 rupees of groceries on credit. Mandli will read it back and ask before saving.",
      hint: "Tap a phrase to hear how Mandli responds, or open the Voice Counter directly.",
    },
    "hi-IN": {
      title: "चरण 4: पहली एंट्री बोलकर देखें",
      spoken:
        "सेटअप पूरा हो गया! नीचे वॉइस काउंटर खोलें दबाएं और बोलें: रमेश ने 850 रुपये का सामान उधार लिया। मंडली सेव करने से पहले आपसे पूछेगा।",
      hint: "उदाहरण सुनने के लिए किसी कार्ड पर टैप करें या वॉइस काउंटर खोलें।",
    },
    "te-IN": {
      title: "దశ 4: మొదటి ఎంట్రీ మాట్లాడి చూడండి",
      spoken:
        "సెటప్ పూర్తయింది! కింద వాయిస్ కౌంటర్ తెరవండి నొక్కి ఇలా మాట్లాడండి: రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను. సేవ్ చేసే ముందు మండ్లీ మీ అనుమతి అడుగుతుంది.",
      hint: "ఉదాహరణ వినడానికి నొక్కండి లేదా నేరుగా వాయిస్ కౌంటర్ తెరవండి.",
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
      await mandliApi.updateShopConfig(getActiveShopId(), newType, uiLanguage);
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

  const t = getLanguagePack(uiLanguage).strings;

  const samplePhrases =
    guideLang === "hi-IN"
      ? [
          "रमेश ने 850 रुपये का सामान उधार लिया",
          "दो किलो चावल नकद बेचे",
          "आज कितनी बिक्री हुई?",
        ]
      : guideLang === "te-IN"
        ? [
            "రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను",
            "రెండు కిలోల బియ్యం నగదుకు అమ్మాను",
            "ఈరోజు మొత్తం అమ్మకాలు ఎంత?",
          ]
        : [
            "Ramesh took 850 rupees of groceries on credit",
            "Sold 2 kg basmati rice for 360 cash",
            "How much did I sell today?",
          ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary-deep/75 p-4 backdrop-blur-sm"
    >
      <div
        dir={pack.direction}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-surface-lowest border border-outline-variant shadow-xl overflow-hidden"
      >
        {/* Top Header */}
        <div className="bg-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-secondary-fixed">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-secondary-fixed">
                  {t.guidedSetup} · {step} / 4
                </div>
                <h2 className="text-lg font-display font-extrabold">{currentStep.title}</h2>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void speakSmart(currentStep.spoken, guideLang, navigator.onLine)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 transition-colors"
              >
                <Volume2 className="h-4 w-4 text-secondary-fixed" /> {t.readAloud}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  onClose();
                }}
                className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
                aria-label="Close Guided Setup"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* 4-Step Progress Track */}
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className={`h-1.5 rounded-full transition-all ${
                  n <= step ? "bg-secondary-fixed" : "bg-white/20"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Simultaneous Voice Transcript Box */}
          <div className="rounded-2xl border border-outline-variant/60 bg-surface-low p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-primary">
              <span className="flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-secondary" /> Spoken Guide ({guideLang})
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-on-surface-variant normal-case font-semibold">
                <input
                  type="checkbox"
                  checked={voiceActive}
                  onChange={(e) => setVoiceActive(e.target.checked)}
                  className="rounded text-primary focus:ring-primary"
                />
                Auto-speak steps
              </label>
            </div>
            <p className="text-base font-bold text-on-surface leading-relaxed">{currentStep.spoken}</p>
            <p className="text-xs text-on-surface-variant">{currentStep.hint}</p>
          </div>

          {step === 1 && (
            <div className="space-y-3">
              {/* Location Auto-Detection Bar */}
              <div className="rounded-2xl border border-outline-variant/60 bg-parchment p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
                    <MapPin className="h-4 w-4 text-primary shrink-0" />
                    <span>Auto-select language from your shop&apos;s location</span>
                  </div>
                  <button
                    type="button"
                    disabled={locBusy}
                    onClick={() => void handleDetectLocation()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-container disabled:opacity-50"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {locBusy ? t.thinking : t.useLocation}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-on-surface-variant mr-1">Or tap state:</span>
                  {STATE_LANGUAGE_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset.state}
                      type="button"
                      onClick={() => {
                        onSelectUiLanguage(preset.locale);
                        const matched = getLanguagePack(preset.locale);
                        setLocNotice(`${preset.state} → ${matched.nativeName}`);
                      }}
                      className="rounded-full border border-outline-variant/60 bg-surface-lowest px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:border-primary"
                    >
                      {preset.state.split("/")[0].trim()}
                    </button>
                  ))}
                </div>
                {locNotice && <div className="text-xs font-bold text-secondary">{locNotice}</div>}
              </div>

              <div className="flex items-center gap-1.5 text-xs font-bold text-secondary">
                <Mic className="h-3.5 w-3.5" /> {t.voiceAndScreenReady}:
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {SCHEDULED_LANGUAGES.filter((l) => l.voiceSupported).map((lang) => (
                  <button
                    key={lang.locale}
                    type="button"
                    onClick={() => onSelectUiLanguage(lang.locale)}
                    className={`rounded-2xl border p-3.5 text-left transition-all ${
                      uiLanguage === lang.locale
                        ? "border-primary bg-primary text-white shadow-md"
                        : "border-secondary/30 bg-surface-low text-on-surface hover:border-primary/50"
                    }`}
                  >
                    <div className="text-base font-extrabold">{lang.nativeName}</div>
                    <div
                      className={`text-xs ${
                        uiLanguage === lang.locale ? "text-secondary-fixed" : "text-on-surface-variant"
                      }`}
                    >
                      {lang.name}
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface-variant pt-1">
                <Globe className="h-3.5 w-3.5" /> {t.moreScreenLanguages}:
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 max-h-40 overflow-y-auto pr-1">
                {SCHEDULED_LANGUAGES.filter((l) => !l.voiceSupported).map((lang) => (
                  <button
                    key={lang.locale}
                    type="button"
                    dir={lang.direction}
                    onClick={() => onSelectUiLanguage(lang.locale)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                      uiLanguage === lang.locale
                        ? "border-primary bg-primary text-white font-bold"
                        : "border-outline-variant/60 bg-surface-low text-on-surface hover:border-primary/40"
                    }`}
                  >
                    <div className="font-extrabold truncate">{lang.nativeName}</div>
                    <div
                      className={`text-[10px] truncate ${
                        uiLanguage === lang.locale ? "text-secondary-fixed" : "text-on-surface-variant"
                      }`}
                    >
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
                        ? "border-primary bg-surface-low ring-2 ring-secondary-container"
                        : "border-outline-variant/60 hover:border-primary/40"
                    }`}
                  >
                    <Store className="h-7 w-7 text-primary mb-2" />
                    <div className="text-base font-extrabold text-on-surface">{s.title}</div>
                    <div className="mt-1 text-xs text-on-surface-variant">{s.desc}</div>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-outline-variant/60 bg-parchment p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
                    <Phone className="h-4 w-4 text-primary" />
                    <span>Protect Ledger with Mobile Number + OTP (Optional)</span>
                  </div>
                  {otpVerified && (
                    <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-[11px] font-bold text-primary">
                      Verified ✓
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+91 98480 12345"
                    className="flex-1 min-w-[160px] rounded-xl border border-outline-variant bg-surface-lowest px-3 py-2 text-sm font-semibold focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSendOtp()}
                    className="rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white hover:bg-primary-container"
                  >
                    Get OTP
                  </button>
                  {challengeId && !otpVerified && (
                    <>
                      <input
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="6-digit OTP"
                        className="w-28 rounded-xl border border-outline-variant bg-surface-lowest px-3 py-2 text-sm font-bold text-center tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => void handleVerifyOtp()}
                        className="rounded-xl bg-secondary px-3.5 py-2 text-xs font-bold text-white hover:opacity-90"
                      >
                        Verify OTP
                      </button>
                    </>
                  )}
                </div>
                {otpNotice && <div className="text-xs font-semibold text-primary">{otpNotice}</div>}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="rounded-2xl border border-outline-variant/60 bg-parchment p-4 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
                <QrCode className="h-5 w-5 text-primary" />
                Your Shop UPI ID (PhonePe / GPay / Paytm)
              </div>
              <input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourshop@ybl"
                className="w-full rounded-xl border border-outline-variant bg-surface-lowest px-4 py-3 text-base font-bold text-on-surface focus:border-primary focus:outline-none"
              />
              <label className="flex items-center justify-between rounded-xl bg-surface-lowest border border-outline-variant/60 px-4 py-3 text-sm font-bold text-on-surface cursor-pointer">
                <span>{t.speakIncomingAloud}</span>
                <input
                  type="checkbox"
                  checked={soundboxOn}
                  onChange={(e) => setSoundboxOn(e.target.checked)}
                  className="h-4 w-4 rounded text-primary"
                />
              </label>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-secondary/30 bg-surface-low p-5 text-center space-y-3">
                <CheckCircle2 className="h-12 w-12 text-secondary mx-auto" />
                <div className="text-lg font-display font-extrabold text-on-surface">
                  Your Mandli Shop Assistant Is Ready!
                </div>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                  Tap any example phrase below to hear how natural it sounds, or launch the Voice Counter right away.
                </p>
                <div className="grid gap-2 pt-1 text-left">
                  {samplePhrases.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => void speakSmart(phrase, guideLang, navigator.onLine)}
                      className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant/60 bg-surface-lowest px-3.5 py-2.5 text-xs font-bold text-on-surface hover:border-primary"
                    >
                      <span>“{phrase}”</span>
                      <Volume2 className="h-4 w-4 text-primary shrink-0" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    onClose();
                    navigate("/simple");
                  }}
                  className="mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white shadow-card hover:bg-primary-container transition-colors"
                >
                  <Mic className="h-5 w-5" />
                  Open Voice Counter Now
                </button>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between border-t border-outline-variant/40 pt-4">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-container disabled:opacity-40"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-container"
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
                className="rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-container"
              >
                {t.close}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
