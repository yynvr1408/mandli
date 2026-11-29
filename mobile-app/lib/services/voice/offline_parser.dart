import '../../core/models/mandli_models.dart';

/// Deterministic client-side command parser & localized voice "Close" detector.
/// Mirrors `frontend/src/api/offlineSync.ts` and `SimpleCounterPage.tsx`.
class OfflineCommandParser {
  OfflineCommandParser._();

  static const Map<String, String> _offlineNameMap = {
    'ramesh': 'Ramesh',
    'suresh': 'Suresh',
    'mahesh': 'Mahesh',
    'lakshmi': 'Lakshmi',
    'anita': 'Anita',
    'raju': 'Raju',
    'prakash': 'Prakash',
    'kiran': 'Kiran',
    'meena': 'Meena',
    'रमेश': 'Ramesh',
    'రమేష్': 'Ramesh',
    'सुरेश': 'Suresh',
    'సురేష్': 'Suresh',
    'महेश': 'Mahesh',
    'మహేష్': 'Mahesh',
    'लक्ष्मी': 'Lakshmi',
    'లక్ష్మి': 'Lakshmi',
    'अनीता': 'Anita',
    'अनिता': 'Anita',
    'అనిత': 'Anita',
    'రాజు': 'Raju',
    'राजु': 'Raju',
    'प्रकाश': 'Prakash',
    'ప్రకాష్': 'Prakash',
    'किरण': 'Kiran',
    'కిరణ్': 'Kiran',
    'मीना': 'Meena',
    'మీనా': 'Meena',
  };

  static const Set<String> closeCommandPhrases = {
    'close',
    'close voice',
    'close mic',
    'close microphone',
    'close counter',
    'stop listening',
    'stop voice',
    'stop mic',
    'turn off mic',
    'turn off voice',
    'exit voice',
    'done listening',
    'bye',
    'goodbye',
    'बंद',
    'बंद करो',
    'बंद कर दो',
    'माइक बंद',
    'माइक बंद करो',
    'वॉइस बंद',
    'वॉइस बंद करो',
    'आवाज बंद',
    'आवाज़ बंद',
    'आवाज बंद करो',
    'बस बंद',
    'बस बंद करो',
    'क्लोज',
    'क्लोज करो',
    'క్లోజ్',
    'క్లోజ్ చెయ్యి',
    'క్లోజ్ చేయి',
    'బంద్',
    'బంద్ చెయ్యి',
    'బంద్ చేయి',
    'ఆపు',
    'ఆపెయ్యి',
    'ఆపేయండి',
    'మైక్ ఆపు',
    'మైక్ బంద్',
    'మైక్ బంద్ చెయ్యి',
    'వాయిస్ ఆపు',
    'వాయిస్ క్లోజ్',
  };

  static bool isCloseVoiceCommand(String rawText) {
    final cleaned = rawText
        .toLowerCase()
        .replaceAll(RegExp(r'[.,!?;:\x27"()।॥]'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    if (cleaned.isEmpty) return false;
    if (closeCommandPhrases.contains(cleaned)) return true;

    final words = cleaned.split(' ');
    if (words.length <= 4) {
      for (final phrase in closeCommandPhrases) {
        if (cleaned == phrase || (phrase.length >= 5 && cleaned.endsWith(' $phrase'))) {
          return true;
        }
      }
    }
    return false;
  }

  static ExtractedCommand parse(
    String utterance,
    String language, {
    OfflineCatalogSnapshot? catalog,
  }) {
    final raw = utterance.trim();
    var normalized = raw;

    if (catalog != null && catalog.aliases.isNotEmpty) {
      for (final al in catalog.aliases) {
        if (al.aliasPhrase.isNotEmpty &&
            normalized.toLowerCase().contains(al.aliasPhrase.toLowerCase())) {
          normalized = normalized.replaceAll(
            RegExp(RegExp.escape(al.aliasPhrase), caseSensitive: false),
            al.canonicalValue,
          );
        }
      }
    }

    final lower = normalized.toLowerCase();

    final looksLikeQuestion = raw.endsWith('?') ||
        RegExp(
          r'^(what|which|when|who|how|did|does|do we|tell me|show me|check|last|latest|recent|yesterday|hello|hi|namaste|help|क्या|कौन|कब|पिछला|आखिरी|बताओ|ఏమిటి|ఎవరు|ఎప్పుడు|ఆఖరి|చివరి)\b',
          caseSensitive: false,
        ).hasMatch(lower);

    if (looksLikeQuestion) {
      return ExtractedCommand(
        intent: 'query_general',
        language: language,
        paymentMethod: 'cash',
        notes: raw,
        confidence: const ConfidenceBreakdown(
          speechRecognition: null,
          intent: 0.7,
          entityExtraction: 0.7,
          source: 'offline_mobile_local_parser',
        ),
        missingFields: const [],
        requiresConfirmation: false,
        isQuery: true,
        rawUtterance: raw,
        extractorUsed: 'offline_mobile_local_parser',
      );
    }

    var intent = 'sale';
    if (RegExp(r'(credit|udhaar|udhar|उधार|అప్పు|బాకీ|అరువు)', caseSensitive: false)
        .hasMatch(normalized)) {
      intent = RegExp(r'(paid|repaid|दिया|चुकाए|కట్టాడు|చెల్లించాడు)', caseSensitive: false)
              .hasMatch(normalized)
          ? 'repayment'
          : 'credit_sale';
    } else if (RegExp(
            r'(paid|repaid|चुकाया|चुकाए|कట్టాడు|చెల్లించాడు|చెల్లించారు)',
            caseSensitive: false)
        .hasMatch(normalized)) {
      if (!RegExp(r'(transport|electricity|rent)', caseSensitive: false).hasMatch(lower)) {
        intent = 'repayment';
      }
    } else if (RegExp(
            r'(spent|expense|transport|rent|electricity|खर्च|ఖర్చు)',
            caseSensitive: false)
        .hasMatch(normalized)) {
      intent = 'expense';
    } else if (RegExp(
            r'(add |purchase|bought stock|खरीदा|కొన్నాను)',
            caseSensitive: false)
        .hasMatch(normalized)) {
      intent = 'purchase';
    }

    OfflineCatalogItem? matchedItem;
    if (catalog != null && catalog.items.isNotEmpty) {
      final sorted = [...catalog.items]
        ..sort((a, b) => b.name.length.compareTo(a.name.length));
      for (final item in sorted) {
        if (lower.contains(item.name.toLowerCase())) {
          matchedItem = item;
          break;
        }
      }
    }

    final qtyMatch = RegExp(
      r'(\d+(?:\.\d+)?)\s*(?:kg|kilograms?|liters?|litres?|l|packets?|pkt|bags?|bottles?|pcs?|pieces?|किलो|लीटर|पैकेट|కేజీ|కిలో)',
      caseSensitive: false,
    ).firstMatch(normalized);
    final quantity = qtyMatch != null ? double.tryParse(qtyMatch.group(1)!) : null;

    final amountMatch = RegExp(
      r'(?:₹|rs\.?|rupees?|रुपये|रुपए|రూపాయల|రూపాయలు)?\s*(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|रुपये|रुपए|రూపాయల|రూపాయలు)',
      caseSensitive: false,
    ).firstMatch(normalized);

    int? amountPaise;
    if (amountMatch != null) {
      final parsed = double.tryParse(amountMatch.group(1)!);
      if (parsed != null) amountPaise = (parsed * 100).round();
    }
    if (amountPaise == null &&
        matchedItem != null &&
        quantity != null &&
        matchedItem.defaultPricePaise > 0) {
      amountPaise = (quantity * matchedItem.defaultPricePaise).round();
    }
    if (amountPaise == null) {
      final bareAmount = RegExp(
        r'(?:for|worth|₹|rs\.?)\s*(\d+(?:\.\d+)?)',
        caseSensitive: false,
      ).firstMatch(normalized);
      if (bareAmount != null) {
        final parsed = double.tryParse(bareAmount.group(1)!);
        if (parsed != null) amountPaise = (parsed * 100).round();
      }
    }

    String? customer;
    if (catalog != null && catalog.customers.isNotEmpty) {
      final sortedCusts = [...catalog.customers]
        ..sort((a, b) => b.name.length.compareTo(a.name.length));
      for (final cust in sortedCusts) {
        final firstWord = cust.name.split(' ').first.toLowerCase();
        if (lower.contains(cust.name.toLowerCase()) ||
            (firstWord.length >= 3 && lower.contains(firstWord))) {
          customer = cust.name;
          break;
        }
      }
    }
    if (customer == null) {
      for (final entry in _offlineNameMap.entries) {
        if (normalized.contains(entry.key) || lower.contains(entry.key.toLowerCase())) {
          customer = entry.value;
          break;
        }
      }
      if (customer != null && catalog != null && catalog.customers.isNotEmpty) {
        final cLower = customer.toLowerCase();
        for (final catCust in catalog.customers) {
          if (catCust.name.toLowerCase().startsWith(cLower)) {
            customer = catCust.name;
            break;
          }
        }
      }
    }
    if (customer == null) {
      final m = RegExp(r'^([A-Z][a-z]{2,})').firstMatch(normalized);
      final candidate = m?.group(1);
      if (candidate != null &&
          !const {'Add', 'Sold', 'Spent', 'Paid', 'Record'}.contains(candidate)) {
        customer = candidate;
      }
    }

    final missingFields = <String>[
      if (amountPaise == null || amountPaise <= 0) 'amount',
      if ((intent == 'credit_sale' || intent == 'repayment') && customer == null) 'customer',
    ];

    final sourceLabel =
        catalog != null ? 'offline_cached_catalog_parser' : 'offline_mobile_local_parser';

    return ExtractedCommand(
      intent: intent,
      language: language,
      customer: customer,
      item: matchedItem?.name,
      quantity: quantity,
      unit: matchedItem?.unit,
      unitPricePaise: matchedItem?.defaultPricePaise,
      totalAmountPaise: amountPaise,
      paymentMethod: intent == 'credit_sale' ? 'credit' : 'cash',
      notes: raw,
      confidence: ConfidenceBreakdown(
        speechRecognition: null,
        intent: 0.78,
        entityExtraction: amountPaise != null ? 0.8 : 0.4,
        source: sourceLabel,
      ),
      missingFields: missingFields,
      requiresConfirmation: true,
      isQuery: false,
      rawUtterance: raw,
      extractorUsed: sourceLabel,
    );
  }
}
