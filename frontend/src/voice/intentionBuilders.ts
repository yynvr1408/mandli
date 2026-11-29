import { getLanguagePack, translateItemLabel } from "../i18n/translations";
import type { CustomerBalance, DailySummary, GroupBuyingOverview, Item, Transaction } from "../types/mandli";
import { formatINR } from "../utils/format";

function pick(lang: string, en: string, hi: string, te: string): string {
  if (lang.startsWith("hi")) return hi;
  if (lang.startsWith("te")) return te;
  return en;
}

export interface BuiltIntention {
  intentionLabel: string;
  displayText: string;
  spokenText: string;
}

export function buildHomeIntention(
  voiceLang: string,
  summary: DailySummary,
  uiLanguage = voiceLang
): BuiltIntention {
  const sales = formatINR(summary.total_sales_paise);
  const cash = formatINR(summary.cash_collected_paise);
  const udhaar = formatINR(summary.outstanding_credit_paise);
  const lowCount = summary.low_stock_items.length;

  const spokenText = pick(
    voiceLang,
    `Today's sales are ${sales}, cash received is ${cash}, customer Udhaar is ${udhaar}, and ${lowCount} items are low on stock.`,
    `आज की कुल बिक्री ${sales} है, नकद ${cash} मिले हैं, कुल उधार ${udhaar} बाकी है, और ${lowCount} सामान कम हैं।`,
    `ఈరోజు మొత్తం అమ్మకాలు ${sales}, వచ్చిన నగదు ${cash}, రావాల్సిన బాకీ ${udhaar}, మరియు ${lowCount} సరుకులు తక్కువగా ఉన్నాయి.`
  );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel: pick(uiLanguage, "Daily Shop Overview", "आज का दुकान सार", "ఈరోజు దుకాణం సారాంశం"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.dailyFinancialSummary,
    displayText: `${t.todaySales}: ${sales} · ${t.cashCollected}: ${cash} · ${t.pendingUdhaar}: ${udhaar} · ${t.lowStockItems}: ${lowCount}`,
    spokenText,
  };
}

export function buildSimpleCounterIntention(
  voiceLang: string,
  uiLanguage = voiceLang
): BuiltIntention {
  const spokenText = pick(
    voiceLang,
    "Tap the green mic button and speak any sale, stock purchase, or customer Udhaar entry.",
    "हरा माइक बटन दबाएं और कोई भी बिक्री, खरीद या उधार बोलकर दर्ज करें।",
    "ఆకుపచ్చ మైక్ బటన్ నొక్కి అమ్మకం, కొనుగోలు లేదా కస్టమర్ బాకీ చెప్పండి."
  );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel: pick(uiLanguage, "Quick Voice Billing", "बोलकर तुरंत एंट्री", "త్వరిత మాటల బిల్లింగ్"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.navCounter,
    displayText: `${t.tapAndSpeak} — ${t.filterSales}, ${t.filterPurchases}, ${t.filterUdhaar}`,
    spokenText,
  };
}

export function buildVoiceDeskIntention(
  voiceLang: string,
  uiLanguage = voiceLang
): BuiltIntention {
  const spokenText = pick(
    voiceLang,
    "Ask who owes the most, check low stock, or tell me to correct a past transaction.",
    "पूछें किसका उधार सबसे ज़्यादा है, कम सामान जानें, या पिछली एंट्री सुधारें।",
    "ఎవరి బాకీ ఎక్కువ ఉందో అడగండి, తక్కువ సరుకు చూడండి లేదా పాత లెక్కను మార్చండి."
  );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel: pick(uiLanguage, "Ask or Correct Ledger", "पूछताछ और सुधार", "ప్రశ్నలు & సవరణలు"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.voiceDeskTitle,
    displayText: t.voiceDeskSubtitle,
    spokenText,
  };
}

export function buildPaymentsIntention(
  voiceLang: string,
  events: any[],
  uiLanguage = voiceLang
): BuiltIntention {
  const pending = events.filter((e) => e.status === "pending_review");
  const totalPaise = events
    .filter((e) => e.status !== "dismissed")
    .reduce((s, e) => s + Number(e.amount_paise || 0), 0);

  const spokenText =
    pending.length > 0
      ? pick(
          voiceLang,
          `You have ${pending.length} UPI payments waiting to match, latest is ${formatINR(pending[0].amount_paise)} from ${pending[0].payer_name}.`,
          `${pending.length} नए UPI भुगतान खाते में जोड़ने बाकी हैं, ताज़ा ${pending[0].payer_name} से ${formatINR(pending[0].amount_paise)} का है।`,
          `ఖాతాలో జత చేయాల్సిన ${pending.length} UPI చెల్లింపులు ఉన్నాయి, తాజాగా ${pending[0].payer_name} నుండి ${formatINR(pending[0].amount_paise)} వచ్చాయి.`
        )
      : pick(
          voiceLang,
          `All ${events.length} UPI payments totaling ${formatINR(totalPaise)} are already matched in your ledger.`,
          `सभी ${events.length} UPI भुगतान कुल ${formatINR(totalPaise)} खाते में जुड़ चुके हैं।`,
          `మొత్తం ${events.length} UPI చెల్లింపులు ${formatINR(totalPaise)} ఖాతాలో జమ అయ్యాయి.`
        );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel:
        pending.length > 0
          ? pick(uiLanguage, "Pending UPI Alerts", "बकाया UPI अलर्ट", "పెండింగ్ UPI చెల్లింపులు")
          : pick(uiLanguage, "UPI Payments Reconciled", "UPI खाता मिला हुआ है", "UPI చెల్లింపులు సరిపోయాయి"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: pending.length > 0 ? t.awaitingMatch : t.navUpi,
    displayText:
      pending.length > 0
        ? `${t.awaitingMatch}: ${pending.length} (${formatINR(pending[0].amount_paise)} · ${pending[0].payer_name})`
        : `${t.totalPaymentAlerts}: ${events.length} · ${t.verifiedVolume}: ${formatINR(totalPaise)}`,
    spokenText,
  };
}

export function buildLedgerIntention(
  voiceLang: string,
  transactions: Transaction[],
  uiLanguage = voiceLang
): BuiltIntention {
  const active = transactions.filter((t) => t.status === "committed");
  const salesTotal = active
    .filter((t) => t.type === "sale")
    .reduce((s, t) => s + t.total_amount_paise, 0);
  const udhaarTotal = active
    .filter((t) => t.type === "credit_sale")
    .reduce((s, t) => s + t.total_amount_paise, 0);

  const spokenText = pick(
    voiceLang,
    `Showing ${transactions.length} entries with ${formatINR(salesTotal)} in sales and ${formatINR(udhaarTotal)} in credit. Tap any row to revise or print a receipt.`,
    `${transactions.length} सौदे दिख रहे हैं — बिक्री ${formatINR(salesTotal)} और उधार ${formatINR(udhaarTotal)}। रसीद या सुधार के लिए किसी भी लाइन पर दबाएं।`,
    `మొత్తం ${transactions.length} నమోదులు ఉన్నాయి — అమ్మకాలు ${formatINR(salesTotal)}, బాకీ ${formatINR(udhaarTotal)}. రసీదు లేదా మార్పు కోసం ఏదైనా నొక్కండి.`
  );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel: pick(uiLanguage, "Shop Ledger Audit", "बही-खाता जांच", "ఖాతా పుస్తకం పరిశీలన"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.ledgerTitle,
    displayText: `${transactions.length} · ${t.filterSales}: ${formatINR(salesTotal)} · ${t.filterUdhaar}: ${formatINR(udhaarTotal)}`,
    spokenText,
  };
}

export function buildInventoryIntention(
  voiceLang: string,
  items: Item[],
  uiLanguage = voiceLang
): BuiltIntention {
  const lowItems = items.filter((i) => i.is_low_stock);
  const localizedLowNames = lowItems
    .slice(0, 2)
    .map((i) => translateItemLabel(i.name, voiceLang))
    .join(", ");

  const spokenText =
    lowItems.length > 0
      ? pick(
          voiceLang,
          `${lowItems.length} of ${items.length} items are low on stock, including ${localizedLowNames}. Rest are well stocked.`,
          `${items.length} में से ${lowItems.length} सामान कम बचे हैं, जिनमें ${localizedLowNames} शामिल हैं।`,
          `${items.length} సరుకులలో ${lowItems.length} తక్కువగా ఉన్నాయి, వాటిలో ${localizedLowNames} ఉన్నాయి.`
        )
      : pick(
          voiceLang,
          `All ${items.length} shop items are sufficiently stocked right now.`,
          `दुकान के सभी ${items.length} सामान अभी पर्याप्त मात्रा में उपलब्ध हैं।`,
          `దుకాణంలోని అన్ని ${items.length} సరుకులు ప్రస్తుతం సరిపడా నిల్వలో ఉన్నాయి.`
        );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel:
        lowItems.length > 0
          ? pick(uiLanguage, "Restock Priority", "सामान भरने की सूचना", "తక్కువ సరుకు హెచ్చరిక")
          : pick(uiLanguage, "Stock Status Healthy", "पूरा सामान उपलब्ध", "సరుకు నిల్వ బాగుంది"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  const uiLowNames = lowItems
    .slice(0, 2)
    .map((i) => translateItemLabel(i.name, uiLanguage))
    .join(", ");
  return {
    intentionLabel: lowItems.length > 0 ? t.lowStockItems : t.stockTitle,
    displayText:
      lowItems.length > 0
        ? `${t.lowStockItems}: ${lowItems.length} / ${items.length} (${uiLowNames})`
        : `${t.totalItems}: ${items.length} · ${t.synced}`,
    spokenText,
  };
}

export function buildUdhaarIntention(
  voiceLang: string,
  debtors: CustomerBalance[],
  uiLanguage = voiceLang
): BuiltIntention {
  const sorted = [...debtors].sort((a, b) => b.outstanding_paise - a.outstanding_paise);
  const top = sorted[0];
  const total = sorted.reduce((s, d) => s + d.outstanding_paise, 0);

  const spokenText =
    debtors.length === 0
      ? pick(
          voiceLang,
          "Great news — no customers have pending Udhaar right now.",
          "बढ़िया — अभी किसी भी ग्राहक पर कोई उधार बाकी नहीं है।",
          "శుభవార్త — ప్రస్తుతం ఏ కస్టమర్‌పైనా బాకీ లేదు."
        )
      : pick(
          voiceLang,
          `${formatINR(total)} pending across ${debtors.length} customers. Highest due is ${top.name} with ${formatINR(top.outstanding_paise)}. Tap Record Payment or Draft Reminder.`,
          `${debtors.length} ग्राहकों पर कुल ${formatINR(total)} बाकी हैं। सबसे ज़्यादा ${top.name} के ${formatINR(top.outstanding_paise)} बाकी हैं।`,
          `${debtors.length === 1 ? "ఒక కస్టమర్ నుండి" : `${debtors.length} మంది కస్టమర్ల నుండి`} మొత్తం ${formatINR(total)} రావాలి. అత్యధిక బాకీ ${top.name} వద్ద ${formatINR(top.outstanding_paise)} ఉంది.`
        );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel:
        debtors.length === 0
          ? pick(uiLanguage, "Udhaar Clear", "कोई बकाया नहीं", "బాకీలు ఏమీ లేవు")
          : pick(uiLanguage, "Udhaar Recovery Focus", "उधार वसूली प्राथमिकता", "బాకీ వసూలు వివరాలు"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.udhaarTitle,
    displayText:
      debtors.length === 0
        ? t.settledLabel
        : `${t.pendingUdhaar}: ${formatINR(total)} (${debtors.length}) · ${top.name}: ${formatINR(top.outstanding_paise)}`,
    spokenText,
  };
}

export function buildCustomersIntention(
  voiceLang: string,
  customers: CustomerBalance[],
  uiLanguage = voiceLang
): BuiltIntention {
  const withDebt = customers.filter((c) => c.outstanding_paise > 0);
  const owed = withDebt.reduce((s, c) => s + c.outstanding_paise, 0);

  const spokenText = pick(
    voiceLang,
    `You have ${customers.length} customers; ${withDebt.length} have pending balances totaling ${formatINR(owed)}. Tap any customer to inspect or share statement.`,
    `${customers.length} ग्राहक दर्ज हैं, जिनमें ${withDebt.length} पर कुल ${formatINR(owed)} बाकी हैं। किसी ग्राहक का पूरा खाता देखने के लिए दबाएं।`,
    `${customers.length} మంది కస్టమర్లు ఉన్నారు, అందులో ${withDebt.length} మందిపై మొత్తం ${formatINR(owed)} బాకీ ఉంది.`
  );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel: pick(uiLanguage, "Customer Accounts", "ग्राहक खाता सूची", "కస్టమర్ ఖాతాలు"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.customersTitle,
    displayText: `${t.totalCustomers}: ${customers.length} · ${t.withUdhaar}: ${withDebt.length} · ${t.totalOwed}: ${formatINR(owed)}`,
    spokenText,
  };
}

export function buildGroupBuyingIntention(
  voiceLang: string,
  overview: GroupBuyingOverview,
  uiLanguage = voiceLang
): BuiltIntention {
  const savings = overview.opportunities.reduce((s, o) => s + (o.estimated_savings_paise || 0), 0);
  const firstItemRaw = overview.opportunities[0]?.item_name?.replace(/\s*\(Simulated\)/gi, "") || "";
  const firstItem = firstItemRaw ? translateItemLabel(firstItemRaw, voiceLang) : "";

  const spokenText = pick(
    voiceLang,
    `${overview.opportunities.length} bulk pools are open with up to ${formatINR(savings)} estimated savings${firstItem ? `, starting with ${firstItem}` : ""}.`,
    `${overview.opportunities.length} थोक खरीद समूह खुले हैं जिनमें करीब ${formatINR(savings)} की बचत हो सकती है।`,
    `ప్రస్తుతం ${overview.opportunities.length} గ్రూప్ కొనుగోళ్లు అందుబాటులో ఉన్నాయి, సుమారు ${formatINR(savings)} వరకు ఆదా అవుతుంది.`
  );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel: pick(uiLanguage, "Wholesale Bulk Savings", "थोक खरीद बचत", "హోల్‌సేల్ పొదుపు"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.groupBuyTitle,
    displayText: `${t.activePools}: ${overview.opportunities.length} · ${t.estSavings}: ${formatINR(savings)}`,
    spokenText,
  };
}

export function buildReportsIntention(
  voiceLang: string,
  summary: DailySummary,
  isReconciled: boolean,
  uiLanguage = voiceLang
): BuiltIntention {
  const balancePhrase = isReconciled
    ? pick(
        voiceLang,
        "All balances and stock match cleanly.",
        "सभी खाते और स्टॉक बिल्कुल सही मिलते हैं।",
        "అన్ని ఖాతాలు మరియు సరుకులు సరిగ్గా సరిపోయాయి."
      )
    : pick(
        voiceLang,
        "Please check a minor difference in balances.",
        "कृपया खातों में अंतर जांचें।",
        "దయచేసి లెక్కల్లో తేడాను తనిఖీ చేయండి."
      );

  const spokenText = pick(
    voiceLang,
    `Today's total sales are ${formatINR(summary.total_sales_paise)} and cash collected is ${formatINR(summary.cash_collected_paise)}. ${balancePhrase}`,
    `आज की कुल बिक्री ${formatINR(summary.total_sales_paise)} और नकद वसूली ${formatINR(summary.cash_collected_paise)} है। ${balancePhrase}`,
    `ఈరోజు మొత్తం అమ్మకాలు ${formatINR(summary.total_sales_paise)}, వచ్చిన నగదు ${formatINR(summary.cash_collected_paise)}. ${balancePhrase}`
  );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel: pick(uiLanguage, "Daily Audit & Export", "हिसाब मिलान व रिपोर्ट", "నివేదిక & ఖాతా తనిఖీ"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.reportsTitle,
    displayText: `${t.todaySales}: ${formatINR(summary.total_sales_paise)} · ${t.cashCollected}: ${formatINR(summary.cash_collected_paise)} · ${isReconciled ? t.balanceAllMatch : t.balanceDiscrepancy}`,
    spokenText,
  };
}

export function buildSettingsIntention(
  voiceLang: string,
  shopName: string,
  uiLanguage = voiceLang
): BuiltIntention {
  const spokenText = pick(
    voiceLang,
    `Managing settings for ${shopName}. You can switch shop category, 23 languages, or teach local item words.`,
    `${shopName} की व्यवस्था खोल दी गई है। यहाँ से आप दुकान का प्रकार, भाषा या स्थानीय शब्द बदल सकते हैं।`,
    `${shopName} అమరికలు తెరిచాము. ఇక్కడ మీ దుకాణం రకం, 23 భాషలు లేదా స్థానిక పదాలు మార్చుకోవచ్చు.`
  );

  if (["en-IN", "hi-IN", "te-IN"].includes(uiLanguage)) {
    return {
      intentionLabel: pick(uiLanguage, "Shop Profile & Preferences", "दुकान सेटिंग्स", "దుకాణం అమరికలు"),
      displayText: spokenText,
      spokenText,
    };
  }

  const t = getLanguagePack(uiLanguage).strings;
  return {
    intentionLabel: t.settingsTitle,
    displayText: `${t.settingsSubtitle} (${shopName})`,
    spokenText,
  };
}
