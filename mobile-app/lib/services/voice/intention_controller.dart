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
}

typedef VoidCallback = void Function();
