import 'dart:async';

import '../../core/i18n/language_pack.dart';
import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import 'audio_output_bus.dart';

class ScreenIntentionPayload {
  const ScreenIntentionPayload({
    required this.route,
    required this.signature,
    required this.intentionLabel,
    required this.displayText,
    required this.spokenText,
    required this.voiceLocale,
  });

  final String route;
  final String signature;
  final String intentionLabel;
  final String displayText;
  final String spokenText;
  final String voiceLocale;
}

class IntentionGuideController {
  IntentionGuideController({
    required this._audioBus,
    required bool initialAutoVoice,
    required this._onSpeakingChanged,
    required this._onPayloadChanged,
  })  : _autoVoiceEnabled = initialAutoVoice {
    _unsubscribePreempt = _audioBus.subscribePreempt(() {
      _debounceTimer?.cancel();
      _onSpeakingChanged(false);
    });
  }

  final AudioOutputBus _audioBus;
  final void Function(bool speaking) _onSpeakingChanged;
  final void Function(ScreenIntentionPayload? current) _onPayloadChanged;

  bool _autoVoiceEnabled;
  ScreenIntentionPayload? _current;
  String _lastSpokenSignature = '';
  Timer? _debounceTimer;
  VoidCallback? _unsubscribePreempt;

  bool get autoVoiceEnabled => _autoVoiceEnabled;
  ScreenIntentionPayload? get current => _current;

  void setAutoVoiceEnabled(bool enabled) {
    _autoVoiceEnabled = enabled;
    if (!enabled) {
      _debounceTimer?.cancel();
      _audioBus.stop();
      _onSpeakingChanged(false);
    } else if (_current != null) {
      replayCurrent();
    }
  }

  void publish(ScreenIntentionPayload payload, {required bool isOnline}) {
    _current = payload;
    _onPayloadChanged(payload);
    if (!_autoVoiceEnabled) return;
    if (_lastSpokenSignature == payload.signature) return;

    _debounceTimer?.cancel();
    _debounceTimer = Timer(const Duration(milliseconds: 220), () {
      _lastSpokenSignature = payload.signature;
      unawaited(_play(payload, isOnline: isOnline, source: SpeechSource.autoIntention));
    });
  }

  void replayCurrent({bool isOnline = true}) {
    final p = _current;
    if (p == null) return;
    _debounceTimer?.cancel();
    _lastSpokenSignature = p.signature;
    unawaited(_play(p, isOnline: isOnline, source: SpeechSource.user));
  }

  Future<void> _play(
    ScreenIntentionPayload payload, {
    required bool isOnline,
    required SpeechSource source,
  }) async {
    _onSpeakingChanged(true);
    final res = await _audioBus.speakSmart(
      payload.spokenText,
      locale: payload.voiceLocale,
      isOnline: isOnline,
      source: source,
      onEnd: () => _onSpeakingChanged(false),
    );
    if (!res.spoken) {
      _onSpeakingChanged(false);
    }
  }

  void dispose() {
    _debounceTimer?.cancel();
    _unsubscribePreempt?.call();
  }
}

/// Pure builders matching `frontend/src/voice/intentionBuilders.ts` across screens.
class IntentionBuilders {
  IntentionBuilders._();

  static String _pick(String lang, String en, String hi, String te) {
    if (lang.startsWith('hi')) return hi;
    if (lang.startsWith('te')) return te;
    return en;
  }

  static ScreenIntentionPayload home({
    required LanguageRepository repo,
    required String uiLocale,
    required DailySummary summary,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final sales = MandliFormatters.formatInr(summary.totalSalesPaise);
    final cash = MandliFormatters.formatInr(summary.cashCollectedPaise);
    final udhaar = MandliFormatters.formatInr(summary.outstandingCreditPaise);
    final lowCount = summary.lowStockItems.length;

    final spokenText = _pick(
      voiceLang,
      "Today's sales are $sales, cash received is $cash, customer Udhaar is $udhaar, and $lowCount items are low on stock.",
      'आज की कुल बिक्री $sales है, नकद $cash मिले हैं, कुल उधार $udhaar बाकी है, और $lowCount सामान कम हैं।',
      'ఈరోజు మొత్తం అమ్మకాలు $sales, వచ్చిన నగదు $cash, రావాల్సిన బాకీ $udhaar, మరియు $lowCount సరుకులు తక్కువగా ఉన్నాయి.',
    );

    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    final pack = repo.packFor(uiLocale);

    return ScreenIntentionPayload(
      route: '/',
      signature: 'home:$uiLocale:$voiceLang:${summary.totalSalesPaise}:${summary.outstandingCreditPaise}:$lowCount',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Daily Shop Overview', 'आज का दुकान सार', 'ఈరోజు దుకాణం సారాంశం')
          : pack.tr('dailyFinancialSummary'),
      displayText: primaryVoiceUi
          ? spokenText
          : "${pack.tr('todaySales')}: $sales · ${pack.tr('cashCollected')}: $cash · ${pack.tr('pendingUdhaar')}: $udhaar",
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload counter({
    required LanguageRepository repo,
    required String uiLocale,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final spokenText = _pick(
      voiceLang,
      'Tap the green mic button and speak any sale, stock purchase, or customer Udhaar entry.',
      'हरा माइक बटन दबाएं और कोई भी बिक्री, खरीद या उधार बोलकर दर्ज करें।',
      'ఆకుపచ్చ మైక్ బటన్ నొక్కి అమ్మకం, కొనుగోలు లేదా కస్టమర్ బాకీ చెప్పండి.',
    );
    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/counter',
      signature: 'counter:$uiLocale:$voiceLang',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Quick Voice Billing', 'बोलकर तुरंत एंट्री', 'త్వరిత మాటల బిల్లింగ్')
          : pack.tr('navCounter'),
      displayText: primaryVoiceUi ? spokenText : '${pack.tr('tapAndSpeak')} — ${pack.tr('filterSales')}',
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload ledger({
    required LanguageRepository repo,
    required String uiLocale,
    required List<Transaction> txs,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final committed = txs.where((t) => t.status == 'committed').toList();
    final salesTotal = committed
        .where((t) => t.type == 'sale')
        .fold<int>(0, (s, t) => s + t.totalAmountPaise);
    final udhaarTotal = committed
        .where((t) => t.type == 'credit_sale')
        .fold<int>(0, (s, t) => s + t.totalAmountPaise);
    final salesStr = MandliFormatters.formatInr(salesTotal);
    final udhaarStr = MandliFormatters.formatInr(udhaarTotal);

    final spokenText = _pick(
      voiceLang,
      'Showing ${txs.length} entries with $salesStr in sales and $udhaarStr in credit. Tap any row to revise or open a receipt.',
      '${txs.length} सौदे दिख रहे हैं — बिक्री $salesStr और उधार $udhaarStr। रसीद या सुधार के लिए किसी भी लाइन पर दबाएं।',
      'మొత్తం ${txs.length} నమోదులు ఉన్నాయి — అమ్మకాలు $salesStr, బాకీ $udhaarStr. రసీదు కోసం ఏదైనా నొక్కండి.',
    );

    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/ledger',
      signature: 'ledger:$uiLocale:${txs.length}:$salesTotal:$udhaarTotal',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Shop Ledger Audit', 'बही-खाता जांच', 'ఖాతా పుస్తకం పరిశీలన')
          : pack.tr('ledgerTitle'),
      displayText: primaryVoiceUi ? spokenText : '${txs.length} · $salesStr · $udhaarStr',
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload udhaar({
    required LanguageRepository repo,
    required String uiLocale,
    required List<CustomerBalance> debtors,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final outstanding = debtors.fold<int>(0, (s, d) => s + d.outstandingPaise);
    final totalStr = MandliFormatters.formatInr(outstanding);
    final top = debtors.isNotEmpty ? debtors.first : null;
    final topStr = top != null ? MandliFormatters.formatInr(top.outstandingPaise) : '';

    final spokenText = top != null
        ? _pick(
            voiceLang,
            '${debtors.length} customers owe $totalStr total. Highest due is ${top.name} with $topStr.',
            '${debtors.length} ग्राहकों पर कुल $totalStr उधार बाकी है। सबसे ज़्यादा ${top.name} के $topStr हैं।',
            '${debtors.length == 1 ? "ఒక కస్టమర్ నుండి" : "${debtors.length} మంది కస్టమర్ల నుండి"} మొత్తం $totalStr బాకీ ఉంది. ఎక్కువగా ${top.name} వద్ద $topStr ఉంది.',
          )
        : _pick(
            voiceLang,
            'All customer credit accounts are settled.',
            'सभी ग्राहकों का उधार चुकता हो चुका है।',
            'అన్ని కస్టమర్ బాకీలు తీరిపోయాయి.',
          );

    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/udhaar',
      signature: 'udhaar:$uiLocale:${debtors.length}:$outstanding',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Customer Credit Recovery', 'ग्राहक उधार वसूली', 'బాకీ వసూలు జాబితా')
          : pack.tr('udhaarTitle'),
      displayText: primaryVoiceUi ? spokenText : '${debtors.length} · $totalStr',
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload voiceDesk({
    required LanguageRepository repo,
    required String uiLocale,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final spokenText = _pick(
      voiceLang,
      'Ask any question about sales, Udhaar, or low stock — or tell me what to fix in your ledger.',
      'बिक्री, उधार या कम स्टॉक के बारे में कोई भी सवाल पूछें — या खातों में सुधार बोलकर बताएं।',
      'అమ్మకాలు, బాకీలు లేదా సరుకు నిల్వ గురించి ఏ ప్రశ్న అయినా అడగండి — లేదా ఖాతాల్లో మార్పులు చెప్పండి.',
    );
    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/voice-desk',
      signature: 'voice-desk:$uiLocale:$voiceLang',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Ask or Correct Ledger', 'पूछताछ और सुधार', 'ప్రశ్నలు & సవరణలు')
          : pack.tr('voiceDeskTitle'),
      displayText: primaryVoiceUi ? spokenText : pack.tr('voiceDeskSubtitle'),
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload upiAlerts({
    required LanguageRepository repo,
    required String uiLocale,
    required List<PaymentEvent> events,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final pending = events.where((e) => e.status == 'pending_review').toList();
    final totalPaise = events
        .where((e) => e.status != 'dismissed')
        .fold<int>(0, (s, e) => s + e.amountPaise);
    final totalStr = MandliFormatters.formatInr(totalPaise);
    final firstAmtStr =
        pending.isNotEmpty ? MandliFormatters.formatInr(pending.first.amountPaise) : '';

    final spokenText = pending.isNotEmpty
        ? _pick(
            voiceLang,
            'You have ${pending.length} UPI payments waiting to match, latest is $firstAmtStr from ${pending.first.payerName}.',
            '${pending.length} नए UPI भुगतान खाते में जोड़ने बाकी हैं, ताज़ा ${pending.first.payerName} से $firstAmtStr का है।',
            'ఖాతాలో జత చేయాల్సిన ${pending.length} UPI చెల్లింపులు ఉన్నాయి, తాజాగా ${pending.first.payerName} నుండి $firstAmtStr వచ్చాయి.',
          )
        : _pick(
            voiceLang,
            'All ${events.length} UPI payments totaling $totalStr are already matched in your ledger.',
            'सभी ${events.length} UPI भुगतान कुल $totalStr खाते में जुड़ चुके हैं।',
            'మొత్తం ${events.length} UPI చెల్లింపులు $totalStr ఖాతాలో జమ అయ్యాయి.',
          );

    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/upi-alerts',
      signature: 'upi:$uiLocale:${events.length}:${pending.length}:$totalPaise',
      intentionLabel: primaryVoiceUi
          ? (pending.isNotEmpty
              ? _pick(uiLocale, 'Pending UPI Alerts', 'बकाया UPI अलर्ट', 'పెండింగ్ UPI చెల్లింపులు')
              : _pick(uiLocale, 'UPI Payments Reconciled', 'UPI खाता मिला हुआ है', 'UPI చెల్లింపులు సరిపోయాయి'))
          : (pending.isNotEmpty ? pack.tr('awaitingMatch') : pack.tr('navUpi')),
      displayText: primaryVoiceUi
          ? spokenText
          : (pending.isNotEmpty
              ? '${pack.tr('awaitingMatch')}: ${pending.length} ($firstAmtStr · ${pending.first.payerName})'
              : '${pack.tr('totalPaymentAlerts')}: ${events.length} · $totalStr'),
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload stock({
    required LanguageRepository repo,
    required String uiLocale,
    required List<Item> items,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final lowItems = items.where((i) => i.isLowStock).toList();
    final lowNamesVoice =
        lowItems.take(2).map((i) => repo.translateItem(i.name, voiceLang)).join(', ');

    final spokenText = lowItems.isNotEmpty
        ? _pick(
            voiceLang,
            '${lowItems.length} of ${items.length} items are low on stock, including $lowNamesVoice. Rest are well stocked.',
            '${items.length} में से ${lowItems.length} सामान कम बचे हैं, जिनमें $lowNamesVoice शामिल हैं।',
            '${items.length} సరుకులలో ${lowItems.length} తక్కువగా ఉన్నాయి, వాటిలో $lowNamesVoice ఉన్నాయి.',
          )
        : _pick(
            voiceLang,
            'All ${items.length} shop items are sufficiently stocked right now.',
            'दुकान के सभी ${items.length} सामान अभी पर्याप्त मात्रा में उपलब्ध हैं।',
            'దుకాణంలోని అన్ని ${items.length} సరుకులు ప్రస్తుతం సరిపడా నిల్వలో ఉన్నాయి.',
          );

    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/stock',
      signature: 'stock:$uiLocale:${items.length}:${lowItems.length}',
      intentionLabel: primaryVoiceUi
          ? (lowItems.isNotEmpty
              ? _pick(uiLocale, 'Restock Priority', 'सामान भरने की सूचना', 'తక్కువ సరుకు హెచ్చరిక')
              : _pick(uiLocale, 'Stock Status Healthy', 'पूरा सामान उपलब्ध', 'సరుకు నిల్వ బాగుంది'))
          : (lowItems.isNotEmpty ? pack.tr('lowStockItems') : pack.tr('stockTitle')),
      displayText: primaryVoiceUi ? spokenText : '${lowItems.length} / ${items.length}',
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload customers({
    required LanguageRepository repo,
    required String uiLocale,
    required List<CustomerBalance> customers,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final withDebt = customers.where((c) => c.outstandingPaise > 0).toList();
    final owed = withDebt.fold<int>(0, (s, c) => s + c.outstandingPaise);
    final owedStr = MandliFormatters.formatInr(owed);

    final spokenText = _pick(
      voiceLang,
      'You have ${customers.length} customers; ${withDebt.length} have pending balances totaling $owedStr. Tap any customer to inspect details.',
      '${customers.length} ग्राहक दर्ज हैं, जिनमें ${withDebt.length} पर कुल $owedStr बाकी हैं। किसी ग्राहक का पूरा खाता देखने के लिए दबाएं।',
      '${customers.length} మంది కస్టమర్లు ఉన్నారు, అందులో ${withDebt.length} మందిపై మొత్తం $owedStr బాకీ ఉంది.',
    );

    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/customers',
      signature: 'customers:$uiLocale:${customers.length}:${withDebt.length}:$owed',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Customer Accounts', 'ग्राहक खाता सूची', 'కస్టమర్ ఖాతాలు')
          : pack.tr('customersTitle'),
      displayText: primaryVoiceUi ? spokenText : '${customers.length} · ${withDebt.length} · $owedStr',
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload groupBuy({
    required LanguageRepository repo,
    required String uiLocale,
    required GroupBuyingOverview overview,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final savings = overview.opportunities.fold<int>(0, (s, o) => s + o.estimatedSavingsPaise);
    final savingsStr = MandliFormatters.formatInr(savings);
    final firstRaw = overview.opportunities.isNotEmpty
        ? overview.opportunities.first.itemName.replaceAll(RegExp(r'\s*\(Simulated\)', caseSensitive: false), '')
        : '';
    final firstItem = firstRaw.isNotEmpty ? repo.translateItem(firstRaw, voiceLang) : '';

    final spokenText = _pick(
      voiceLang,
      '${overview.opportunities.length} bulk pools are open with up to $savingsStr estimated savings${firstItem.isNotEmpty ? ", starting with $firstItem" : ""}.',
      '${overview.opportunities.length} थोक खरीद समूह खुले हैं जिनमें करीब $savingsStr की बचत हो सकती है।',
      'ప్రస్తుతం ${overview.opportunities.length} గ్రూప్ కొనుగోళ్లు అందుబాటులో ఉన్నాయి, సుమారు $savingsStr వరకు ఆదా అవుతుంది.',
    );

    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/group-buy',
      signature: 'group-buy:$uiLocale:${overview.opportunities.length}:$savings',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Wholesale Bulk Savings', 'थोक खरीद बचत', 'హోల్‌సేల్ పొదుపు')
          : pack.tr('groupBuyTitle'),
      displayText: primaryVoiceUi
          ? spokenText
          : '${pack.tr('activePools')}: ${overview.opportunities.length} · $savingsStr',
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload reports({
    required LanguageRepository repo,
    required String uiLocale,
    required DailySummary summary,
    required bool isReconciled,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final salesStr = MandliFormatters.formatInr(summary.totalSalesPaise);
    final cashStr = MandliFormatters.formatInr(summary.cashCollectedPaise);
    final balancePhrase = isReconciled
        ? _pick(
            voiceLang,
            'All balances and stock match cleanly.',
            'सभी खाते और स्टॉक बिल्कुल सही मिलते हैं।',
            'అన్ని ఖాతాలు మరియు సరుకులు సరిగ్గా సరిపోయాయి.',
          )
        : _pick(
            voiceLang,
            'Please check a minor difference in balances.',
            'कृपया खातों में अंतर जांचें।',
            'దయచేసి లెక్కల్లో తేడాను తనిఖీ చేయండి.',
          );

    final spokenText = _pick(
      voiceLang,
      "Today's total sales are $salesStr and cash collected is $cashStr. $balancePhrase",
      'आज की कुल बिक्री $salesStr और नकद वसूली $cashStr है। $balancePhrase',
      'ఈరోజు మొత్తం అమ్మకాలు $salesStr, వచ్చిన నగదు $cashStr. $balancePhrase',
    );

    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/reports',
      signature: 'reports:$uiLocale:${summary.totalSalesPaise}:${summary.cashCollectedPaise}:$isReconciled',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Daily Audit & Export', 'हिसाब मिलान व रिपोर्ट', 'నివేదిక & ఖాతా తనిఖీ')
          : pack.tr('reportsTitle'),
      displayText: primaryVoiceUi ? spokenText : '$salesStr · $cashStr',
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }

  static ScreenIntentionPayload settings({
    required LanguageRepository repo,
    required String uiLocale,
    required String shopName,
  }) {
    final voiceLang = repo.voiceLocaleFor(uiLocale);
    final spokenText = _pick(
      voiceLang,
      'Managing settings for $shopName. You can switch shop category, 23 languages, or teach local item words.',
      '$shopName की व्यवस्था खोल दी गई है। यहाँ से आप दुकान का प्रकार, भाषा या स्थानीय शब्द बदल सकते हैं।',
      '$shopName అమరికలు తెరిచాము. ఇక్కడ మీ దుకాణం రకం, 23 భాషలు లేదా స్థానిక పదాలు మార్చుకోవచ్చు.',
    );

    final pack = repo.packFor(uiLocale);
    final primaryVoiceUi = uiLocale == 'en-IN' || uiLocale == 'hi-IN' || uiLocale == 'te-IN';
    return ScreenIntentionPayload(
      route: '/settings',
      signature: 'settings:$uiLocale:$shopName',
      intentionLabel: primaryVoiceUi
          ? _pick(uiLocale, 'Shop Profile & Preferences', 'दुकान सेटिंग्स', 'దుకాణం అమరికలు')
          : pack.tr('settingsTitle'),
      displayText: primaryVoiceUi ? spokenText : '${pack.tr('settingsSubtitle')} ($shopName)',
      spokenText: spokenText,
      voiceLocale: voiceLang,
    );
  }
}

typedef VoidCallback = void Function();
