import { translateItemLabel } from "../i18n/domainTranslations";

const HI_0_TO_99: readonly string[] = [
  "शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ",
  "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
  "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस",
  "तीस", "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस",
  "चालीस", "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
  "पचास", "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ",
  "साठ", "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर",
  "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उनासी",
  "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अठासी", "नवासी",
  "नब्बे", "इक्यानवे", "बानवे", "तिरानवे", "चौरानवे", "पचानवे", "छियानवे", "सत्तानवे", "अट्ठानवे", "निन्यानवे",
];

const TE_UNITS: readonly string[] = [
  "సున్నా", "ఒకటి", "రెండు", "మూడు", "నాలుగు", "ఐదు", "ఆరు", "ఏడు", "ఎనిమిది", "తొమ్మిది",
  "పది", "పదకొండు", "పన్నెండు", "పదమూడు", "పద్నాలుగు", "పదిహేను", "పదహారు", "పదిహేడు", "పద్దెనిమిది", "పంతొమ్మిది",
];

const TE_TENS: Record<number, string> = {
  20: "ఇరవై",
  30: "ముప్పై",
  40: "నలభై",
  50: "యాభై",
  60: "అరవై",
  70: "డెబ్బై",
  80: "ఎనభై",
  90: "తొంభై",
};

const EN_0_TO_19 = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
] as const;
const EN_TENS: Record<number, string> = {
  20: "twenty", 30: "thirty", 40: "forty", 50: "fifty", 60: "sixty",
  70: "seventy", 80: "eighty", 90: "ninety",
};

const HI_TERM_MAP: Record<string, string> = {
  upi: "यूपीआई",
  otp: "ओटीपी",
  pdf: "पीडीएफ",
  qr: "क्यूआर",
  utr: "यूटीआर",
  sms: "एसएमएस",
  phonepe: "फ़ोनपे",
  gpay: "गूगल पे",
  "google pay": "गूगल पे",
  paytm: "पेटीएम",
  bhim: "भीम",
  whatsapp: "व्हाट्सएप",
  mandli: "मंडली",
  kirana: "किराना",
  "general store": "जनरल स्टोर",
  "all upi apps": "सभी यूपीआई ऐप",
  cash: "नकद",
  credit: "उधार",
  ramesh: "रमेश",
  suresh: "सुरेश",
  reddy: "रेड्डी",
  lakshmi: "लक्ष्मी",
  sri: "श्री",
  balaji: "बालाजी",
  deccan: "डेक्कन",
  devi: "देवी",
  anil: "अनिल",
  kumar: "कुमार",
  meena: "मीना",
  kumari: "कुमारी",
  venkatesh: "वेंकटेश",
  rao: "राव",
  priya: "प्रिया",
  sharma: "शर्मा",
  kiran: "किरण",
  babu: "बाबू",
  srinivas: "श्रीनिवास",
  goud: "गौड़",
  padma: "पद्मा",
  rani: "रानी",
  mahesh: "महेश",
  yadav: "यादव",
  farida: "फ़रीदा",
  begum: "बेगम",
  naveen: "नवीन",
  gupta: "गुप्ता",
  swathi: "स्वाति",
  harish: "हरीश",
  chandra: "चंद्रा",
};

const TE_TERM_MAP: Record<string, string> = {
  upi: "యూపీఐ",
  otp: "ఓటీపీ",
  pdf: "పీడీఎఫ్",
  qr: "క్యూఆర్",
  utr: "యూటీఆర్",
  sms: "ఎస్ఎంఎస్",
  phonepe: "ఫోన్ పే",
  gpay: "గూగుల్ పే",
  "google pay": "గూగుల్ పే",
  paytm: "పేటీఎం",
  bhim: "భీమ్",
  whatsapp: "వాట్సాప్",
  mandli: "మండ్లీ",
  kirana: "కిరాణా",
  "general store": "జనరల్ స్టోర్",
  "all upi apps": "అన్ని యూపీఐ యాప్స్",
  cash: "నగదు",
  credit: "బాకీ",
  ramesh: "రమేష్",
  suresh: "సురేష్",
  reddy: "రెడ్డి",
  lakshmi: "లక్ష్మి",
  sri: "శ్రీ",
  balaji: "బాలాజీ",
  deccan: "డెక్కన్",
  devi: "దేవి",
  anil: "అనిల్",
  kumar: "కుమార్",
  meena: "మీనా",
  kumari: "కుమారి",
  venkatesh: "వెంకటేష్",
  rao: "రావు",
  priya: "ప్రియా",
  sharma: "శర్మ",
  kiran: "కిరణ్",
  babu: "బాబు",
  srinivas: "శ్రీనివాస్",
  goud: "గౌడ్",
  padma: "పద్మ",
  rani: "రాణి",
  mahesh: "మహేష్",
  yadav: "యాదవ్",
  farida: "ఫరీదా",
  begum: "బేగం",
  naveen: "నవీన్",
  gupta: "గుప్తా",
  swathi: "స్వాతి",
  harish: "హరీష్",
  chandra: "చంద్ర",
};

const MONTHS: Record<string, [string, string, string]> = {
  jan: ["January", "जनवरी", "జనవరి"],
  feb: ["February", "फ़रवरी", "ఫిబ్రవరి"],
  mar: ["March", "मार्च", "మార్చి"],
  apr: ["April", "अप्रैल", "ఏప్రిల్"],
  may: ["May", "मई", "మే"],
  jun: ["June", "जून", "జూన్"],
  jul: ["July", "जुलाई", "జులై"],
  aug: ["August", "अगस्त", "ఆగస్టు"],
  sep: ["September", "सितंबर", "సెప్టెంబర్"],
  sept: ["September", "सितंबर", "సెప్టెంబర్"],
  oct: ["October", "अक्टूबर", "అక్టోబర్"],
  nov: ["November", "नवंबर", "నవంబర్"],
  dec: ["December", "दिसंबर", "డిసెంబర్"],
};

const MONTH_KEYS = ["", "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const KNOWN_CATALOG_ITEMS = [
  "Sona Masoori Rice", "Basmati Rice", "Wheat Flour (Atta)", "Toor Dal", "Moong Dal",
  "Chana Dal", "Urad Dal", "Refined Sugar", "Jaggery (Gur)", "Iodized Salt",
  "Sunflower Cooking Oil", "Groundnut Oil", "Cow Ghee", "Mustard Oil", "Fresh Milk",
  "Curd Cup", "Tea Powder", "Instant Coffee", "Parle-G Biscuits", "Marie Gold Biscuits",
  "Good Day Butter", "Instant Noodles", "Potato Chips", "Roasted Peanuts", "Turmeric Powder",
  "Red Chilli Powder", "Coriander Powder", "Cumin Seeds (Jeera)", "Mustard Seeds", "Garam Masala",
  "Poha (Flattened Rice)", "Suji / Rava", "Besan (Gram Flour)", "Bath Soap", "Detergent Powder",
  "Washing Powder", "Dishwash Bar", "Toothpaste", "Hair Oil", "Tamarind", "Assorted Groceries",
  "Blouse Stitching", "Shirt Stitching", "Trouser Stitching", "Kurta Stitching",
  "Garment Alteration", "Cotton Fabric", "Cotton Lining", "Sewing Thread Spool",
];

const UNIT_DEFS: Array<{
  regex: RegExp;
  en: [string, string];
  hi: [string, string];
  te: [string, string];
}> = [
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:kgs?|kilograms?|కిలోలు|కిలోల|కిలో|కేజీలు|కేజీ|किलोग्राम|किलो)\b/gi, en: ["kilogram", "kilograms"], hi: ["किलो", "किलो"], te: ["కిలో", "కిలోలు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:gms?|grams?|గ్రాములు|గ్రాము|గ్రా|ग्राम)\b/gi, en: ["gram", "grams"], hi: ["ग्राम", "ग्राम"], te: ["గ్రాము", "గ్రాములు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:ltrs?|litres?|liters?|l|లీటర్లు|లీటర్ల|లీటర్|లీ|लीटर)\b/gi, en: ["litre", "litres"], hi: ["लीटर", "लीटर"], te: ["లీటర్", "లీటర్లు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:ml|millilitres?|milliliters?|మిల్లీలీటర్లు|మిల్లీలీటర్|मिलीलीटर)\b/gi, en: ["millilitre", "millilitres"], hi: ["मिलीलीटर", "मिलीलीटर"], te: ["మిల్లీలీటర్", "మిల్లీలీటర్లు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:pcs|pc|pieces?|పీసులు|పీసు|పీస్|पीस|नग)\b/gi, en: ["piece", "pieces"], hi: ["पीस", "पीस"], te: ["పీసు", "పీసులు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:pkts?|packets?|packs?|pack|ప్యాకెట్లు|ప్యాకెట్ల|ప్యాకెట్|पैकेट)\b/gi, en: ["packet", "packets"], hi: ["पैकेट", "पैकेट"], te: ["ప్యాకెట్", "ప్యాకెట్లు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:bags?|బస్తాలు|బస్తాల|బస్తా|बोरियां|बोरी)\b/gi, en: ["bag", "bags"], hi: ["बोरी", "बोरियां"], te: ["బస్తా", "బస్తాలు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:bottles?|బాటిళ్లు|బాటిళ్ళు|బాటిల్|बोतलें|बोतल)\b/gi, en: ["bottle", "bottles"], hi: ["बोतल", "बोतलें"], te: ["బాటిల్", "బాటిళ్లు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:boxes|box|బాక్సులు|బాక్స్|डिब्बे|डिब्बा)\b/gi, en: ["box", "boxes"], hi: ["डिब्बा", "डिब्बे"], te: ["బాక్స్", "బాక్సులు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:doz|dozens?|డజన్లు|డజను|दर्जन)\b/gi, en: ["dozen", "dozen"], hi: ["दर्जन", "दर्जन"], te: ["డజను", "డజన్లు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:mtrs?|meters?|metres?|మీటర్లు|మీటర్|मीटर)\b/gi, en: ["meter", "meters"], hi: ["मीटर", "मीटर"], te: ["మీటర్", "మీటర్లు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:sets?|సెట్లు|సెట్|सेट)\b/gi, en: ["set", "sets"], hi: ["सेट", "सेट"], te: ["సెట్", "సెట్లు"] },
  { regex: /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:rolls?|రోల్స్|రోల్|रोल)\b/gi, en: ["roll", "rolls"], hi: ["रोल", "रोल"], te: ["రోల్", "రోల్స్"] },
];

export function intToHindi(n: number): string {
  if (n < 0) return `माइनस ${intToHindi(-n)}`;
  if (n < 100) return HI_0_TO_99[n];
  if (n > 999_999_999) {
    return String(n).split("").map((d) => HI_0_TO_99[Number(d)]).join(" ");
  }

  const parts: string[] = [];
  let rem = n;
  const crore = Math.floor(rem / 10_000_000);
  rem %= 10_000_000;
  if (crore) parts.push(`${intToHindi(crore)} करोड़`);
  const lakh = Math.floor(rem / 100_000);
  rem %= 100_000;
  if (lakh) parts.push(`${intToHindi(lakh)} लाख`);
  const thousand = Math.floor(rem / 1_000);
  rem %= 1_000;
  if (thousand) parts.push(`${intToHindi(thousand)} हज़ार`);
  const hundred = Math.floor(rem / 100);
  rem %= 100;
  if (hundred) parts.push(`${HI_0_TO_99[hundred]} सौ`);
  if (rem) parts.push(HI_0_TO_99[rem]);
  return parts.join(" ");
}

export function intToTelugu(n: number, beforeNoun = false, adj = false): string {
  if (n < 0) return `మైనస్ ${intToTelugu(-n, beforeNoun, adj)}`;
  if (n === 0) return TE_UNITS[0];
  if (n === 1) return beforeNoun || adj ? "ఒక" : "ఒకటి";
  if (n < 20) return TE_UNITS[n];
  if (n < 100) {
    const tens = Math.floor(n / 10) * 10;
    const unit = n % 10;
    if (unit === 0) return TE_TENS[tens];
    const unitWord = unit === 1 && adj ? "ఒక" : TE_UNITS[unit];
    return `${TE_TENS[tens]} ${unitWord}`;
  }
  if (n > 999_999_999) {
    return String(n).split("").map((d) => TE_UNITS[Number(d)]).join(" ");
  }

  if (n < 1_000) {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h === 1) return rem === 0 ? "వంద" : `నూట ${intToTelugu(rem, beforeNoun, adj)}`;
    if (rem === 0) return `${TE_UNITS[h]} ${beforeNoun || adj ? "వందల" : "వందలు"}`;
    return `${TE_UNITS[h]} వందల ${intToTelugu(rem, beforeNoun, adj)}`;
  }

  if (n < 100_000) {
    const k = Math.floor(n / 1_000);
    const rem = n % 1_000;
    if (k === 1) return rem === 0 ? "వెయ్యి" : `వెయ్యి ${intToTelugu(rem, beforeNoun, adj)}`;
    const kw = intToTelugu(k, false, true);
    if (rem === 0) return `${kw} ${beforeNoun || adj ? "వేల" : "వేలు"}`;
    return `${kw} వేల ${intToTelugu(rem, beforeNoun, adj)}`;
  }

  if (n < 10_000_000) {
    const lakh = Math.floor(n / 100_000);
    const rem = n % 100_000;
    if (lakh === 1) return rem === 0 ? "ఒక లక్ష" : `ఒక లక్ష ${intToTelugu(rem, beforeNoun, adj)}`;
    const lw = intToTelugu(lakh, false, true);
    if (rem === 0) return `${lw} ${beforeNoun || adj ? "లక్షల" : "లక్షలు"}`;
    return `${lw} లక్షల ${intToTelugu(rem, beforeNoun, adj)}`;
  }

  const crore = Math.floor(n / 10_000_000);
  const rem = n % 10_000_000;
  if (crore === 1) return rem === 0 ? "ఒక కోటి" : `ఒక కోటి ${intToTelugu(rem, beforeNoun, adj)}`;
  const cw = intToTelugu(crore, false, true);
  if (rem === 0) return `${cw} ${beforeNoun || adj ? "కోట్ల" : "కోట్లు"}`;
  return `${cw} కోట్ల ${intToTelugu(rem, beforeNoun, adj)}`;
}

function enUnderThousand(n: number): string {
  if (n < 20) return EN_0_TO_19[n];
  if (n < 100) {
    const tens = Math.floor(n / 10) * 10;
    const unit = n % 10;
    return unit === 0 ? EN_TENS[tens] : `${EN_TENS[tens]} ${EN_0_TO_19[unit]}`;
  }
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  return rem === 0
    ? `${EN_0_TO_19[hundreds]} hundred`
    : `${EN_0_TO_19[hundreds]} hundred and ${enUnderThousand(rem)}`;
}

function intToEnIndian(n: number): string {
  if (n < 0) return `minus ${intToEnIndian(-n)}`;
  if (n > 999_999_999) return String(n).split("").map((d) => EN_0_TO_19[Number(d)]).join(" ");
  if (n < 1_000) return enUnderThousand(n);
  const parts: string[] = [];
  let rem = n;
  const crore = Math.floor(rem / 10_000_000);
  rem %= 10_000_000;
  if (crore) parts.push(`${enUnderThousand(crore)} crore`);
  const lakh = Math.floor(rem / 100_000);
  rem %= 100_000;
  if (lakh) parts.push(`${enUnderThousand(lakh)} lakh`);
  const thousand = Math.floor(rem / 1_000);
  rem %= 1_000;
  if (thousand) parts.push(`${enUnderThousand(thousand)} thousand`);
  if (rem) parts.push(enUnderThousand(rem));
  return parts.join(" ");
}

function numberStrToWords(rawNum: string, langIdx: number, beforeNoun = false): string {
  const clean = rawNum.replace(/,/g, "").trim();
  if (!clean) return rawNum;
  if (clean.includes(".")) {
    const [intS, fracS] = clean.split(".", 2);
    const intVal = Number(intS || "0");
    const fracTrimmed = fracS.replace(/0+$/, "");
    if (!fracTrimmed) return numberStrToWords(String(intVal), langIdx, beforeNoun);
    if (langIdx === 2) {
      if (intVal === 0 && fracTrimmed === "5" && beforeNoun) return "అర";
      const head = intToTelugu(intVal);
      const tail = fracTrimmed.split("").map((d) => TE_UNITS[Number(d)] ?? d).join(" ");
      return `${head} పాయింట్ ${tail}`.trim();
    }
    if (langIdx === 1) {
      if (intVal === 0 && fracTrimmed === "5" && beforeNoun) return "आधा";
      const head = intToHindi(intVal);
      const tail = fracTrimmed.split("").map((d) => HI_0_TO_99[Number(d)] ?? d).join(" ");
      return `${head} दशमलव ${tail}`.trim();
    }
    if (langIdx === 0) {
      if (intVal === 0 && fracTrimmed === "5" && beforeNoun) return "half";
      const head = intToEnIndian(intVal);
      const tail = fracTrimmed.split("").map((d) => EN_0_TO_19[Number(d)]).join(" ");
      return `${head} point ${tail}`.trim();
    }
    return clean;
  }

  const val = Number(clean);
  if (!Number.isFinite(val)) return clean;
  if (langIdx === 2) return intToTelugu(Math.trunc(val), beforeNoun);
  if (langIdx === 1) return intToHindi(Math.trunc(val));
  return intToEnIndian(Math.trunc(val));
}

function formatCurrencyPhrase(sign: string, rawNum: string, langIdx: number, tePossessive = false): string {
  const clean = rawNum.replace(/,/g, "").trim();
  const [intS, fracS = ""] = clean.split(".", 2);
  const rupees = Number(intS || "0");
  const paise = fracS ? Number((fracS + "00").slice(0, 2)) : 0;
  const minus = sign === "-" ? (langIdx === 2 ? "మైనస్ " : langIdx === 1 ? "माइनस " : "minus ") : "";

  if (langIdx === 2) {
    if (rupees === 0 && paise > 0) {
      return `${minus}${intToTelugu(paise, true)} ${paise === 1 ? "పైసా" : "పైసలు"}`;
    }
    const rUnit = tePossessive || paise > 0 ? "రూపాయల" : rupees === 1 ? "రూపాయి" : "రూపాయలు";
    let res = `${minus}${intToTelugu(rupees, true)} ${rUnit}`;
    if (paise > 0) {
      res += ` ${intToTelugu(paise, true)} ${paise === 1 ? "పైసా" : "పైసలు"}`;
    }
    return res;
  }

  if (langIdx === 1) {
    if (rupees === 0 && paise > 0) {
      return `${minus}${intToHindi(paise)} ${paise === 1 ? "पैसा" : "पैसे"}`;
    }
    let res = `${minus}${intToHindi(rupees)} ${rupees === 1 ? "रुपया" : "रुपये"}`;
    if (paise > 0) {
      res += ` ${intToHindi(paise)} ${paise === 1 ? "पैसा" : "पैसे"}`;
    }
    return res;
  }

  if (rupees === 0 && paise > 0) {
    return `${minus}${intToEnIndian(paise)} ${paise === 1 ? "paisa" : "paise"}`;
  }
  const rWord = intToEnIndian(rupees);
  let res = `${minus}${rWord} ${rupees === 1 && paise === 0 ? "rupee" : "rupees"}`;
  if (paise > 0) {
    res += ` and ${intToEnIndian(paise)} ${paise === 1 ? "paisa" : "paise"}`;
  }
  return res;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceDatesAndTimes(text: string, langIdx: number): string {
  let out = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (full, y, mStr, dStr) => {
    const mo = Number(mStr);
    if (mo >= 1 && mo <= 12) {
      return `${Number(dStr)} ${MONTHS[MONTH_KEYS[mo]][langIdx]} ${y}`;
    }
    return full;
  });

  if (langIdx > 0) {
    for (const [abbr, names] of Object.entries(MONTHS)) {
      out = out.replace(new RegExp(`\\b${abbr}\\b`, "gi"), names[langIdx]);
    }
  }

  return out.replace(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?\b/gi, (full, hStr, mStr, ampmRaw = "") => {
    if (langIdx === 0) return full;
    const hr = Number(hStr);
    const mn = Number(mStr);
    const ampm = ampmRaw.toUpperCase();
    let hr24 = hr;
    if (ampm === "PM" && hr < 12) hr24 += 12;
    else if (ampm === "AM" && hr === 12) hr24 = 0;

    if (langIdx === 2) {
      const period = ampm
        ? hr24 >= 20 || hr24 < 4
          ? "రాత్రి "
          : hr24 < 12
            ? "ఉదయం "
            : hr24 < 16
              ? "మధ్యాహ్నం "
              : "సాయంత్రం "
        : "";
      return mn === 0 ? `${period}${hr} గంటలు` : `${period}${hr} గంటల ${mn} నిమిషాలు`;
    }

    const periodHi = ampm
      ? hr24 >= 20 || hr24 < 4
        ? "रात "
        : hr24 < 12
          ? "सुबह "
          : hr24 < 17
            ? "दोपहर "
            : "शाम "
      : "";
    return mn === 0 ? `${periodHi}${hr} बजे` : `${periodHi}${hr} बजकर ${mn} मिनट`;
  });
}

export function formatTextForSpeech(text: string, locale: string): string {
  const lang = (locale || "en-IN").toLowerCase();
  const langIdx = lang.startsWith("te") ? 2 : lang.startsWith("hi") ? 1 : 0;

  let out = (text || "")
    .replace(/…/g, ", ")
    .replace(/\.\.\./g, ", ")
    .replace(/[*_`#✓]+/g, "")
    .replace(/\((?:Demo|Simulated)\)/gi, "");

  out = replaceDatesAndTimes(out, langIdx);

  out = out.replace(/(?:\+\d{1,3}[\s-]?)?\b\d{5}[\s-]\d{5}\b|\b\d{10,}\b/g, (m) => {
    const digitsTable = langIdx === 2 ? TE_UNITS : langIdx === 1 ? HI_0_TO_99 : EN_0_TO_19;
    return m.replace(/\D/g, "").split("").map((d) => digitsTable[Number(d)]).join(" ");
  });

  out = out.replace(
    /(?:(-)\s*)?(?:₹|rs\.?|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)(?:\s*\/-)?/gi,
    (_m, sign: string | undefined, rawNum: string) => formatCurrencyPhrase(sign || "", rawNum, langIdx)
  );

  out = out.replace(
    /(?<!\d)(\d+(?:,\d+)*(?:\.\d+)?)\s*(rupees?|rs\.?|रुपये|रुपए|रुपया|రూపాయలు|రూపాయల|రూపాయి)(?!\w)/giu,
    (_m, rawNum: string, unit: string) => formatCurrencyPhrase("", rawNum, langIdx, unit === "రూపాయల")
  );

  for (const def of UNIT_DEFS) {
    out = out.replace(def.regex, (_m, rawQ: string) => {
      const cleanQ = rawQ.replace(/,/g, "");
      const isSingular = Number(cleanQ) === 1 || cleanQ === "0.5";
      const pair = langIdx === 2 ? def.te : langIdx === 1 ? def.hi : def.en;
      const unitWord = isSingular ? pair[0] : pair[1];
      if (langIdx > 0) {
        return `${numberStrToWords(cleanQ, langIdx, true)} ${unitWord}`;
      }
      return `${numberStrToWords(cleanQ, 0, true)} ${unitWord}`;
    });
  }

  if (langIdx === 2) {
    out = out
      .replace(/\bRs\.?\b/gi, "రూపాయలు")
      .replace(/\s*&\s*/g, " మరియు ")
      .replace(/%/g, " శాతం");
  } else if (langIdx === 1) {
    out = out
      .replace(/\bRs\.?\b/gi, "रुपये")
      .replace(/\s*&\s*/g, " और ")
      .replace(/%/g, " प्रतिशत");
  } else {
    out = out
      .replace(/\bRs\.?\b/gi, "rupees")
      .replace(/\s*&\s*/g, " and ")
      .replace(/%/g, " percent")
      .replace(/\bUPI\b/g, "U P I");
  }

  if (langIdx > 0) {
    for (const itemName of [...KNOWN_CATALOG_ITEMS].sort((a, b) => b.length - a.length)) {
      const translated = translateItemLabel(itemName, locale);
      if (translated && translated !== itemName) {
        out = out.replace(new RegExp(`(?<!\\w)${escapeRegex(itemName)}(?!\\w)`, "gi"), translated);
      }
    }
    const termMap = langIdx === 2 ? TE_TERM_MAP : HI_TERM_MAP;
    for (const src of Object.keys(termMap).sort((a, b) => b.length - a.length)) {
      out = out.replace(new RegExp(`\\b${escapeRegex(src)}\\b`, "gi"), termMap[src]);
    }
    const slashWord = langIdx === 2 ? " లేదా " : " या ";
    out = out.replace(/([\p{L}\p{M}])\s*\/\s*([\p{L}\p{M}])/gu, `$1${slashWord}$2`);
  }

  out = out.replace(/\b(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)\b/g, (_m, n: string) => n.replace(/,/g, ""));
  out = out.replace(/\b(\d+(?:\.\d+)?)\b/g, (_m, n: string) => numberStrToWords(n, langIdx));

  return out
    .replace(/\s*[·•|—–;]\s*/g, ", ")
    .replace(/\(/g, ", ")
    .replace(/\)/g, ", ")
    .replace(/\s*,\s*(?:,\s*)+/g, ", ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,]+|[\s,]+$/g, "");
}
