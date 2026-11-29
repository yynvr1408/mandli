import 'package:intl/intl.dart';

/// Indian Rupee currency and natural speech formatting utilities.
class MandliFormatters {
  MandliFormatters._();

  static final NumberFormat _inrWhole = NumberFormat('#,##,##0', 'en_IN');
  static final NumberFormat _inrFrac = NumberFormat('#,##,##0.00', 'en_IN');

  static String formatInr(num? paise) {
    final safe = (paise ?? 0).round();
    final negative = safe < 0;
    final absPaise = safe.abs();
    final rupees = absPaise / 100.0;
    final hasFraction = (absPaise % 100) != 0;
    final numPart = hasFraction ? _inrFrac.format(rupees) : _inrWhole.format(rupees);
    return '${negative ? '-' : ''}₹$numPart';
  }

  static String formatDateTime(String? iso) {
    if (iso == null || iso.trim().isEmpty) return '—';
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return iso;
    return DateFormat('dd MMM, hh:mm a').format(dt);
  }
}

/// Expands currency marks (`₹`, `Rs.`) and units (`kg`, `l`, `pcs`) into natural
/// spoken words so ElevenLabs & OS TTS sound like fluent local conversation.
class SpeechFormatter {
  SpeechFormatter._();

  static final RegExp _currencyRegex = RegExp(
    r'(?:₹|rs\.?|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)(?:\s*/-)?',
    caseSensitive: false,
  );
  static final RegExp _groupedNumberRegex = RegExp(
    r'\b(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)\b',
  );

  static String formatForSpeech(String text, String locale) {
    final lang = locale.toLowerCase();
    final isTe = lang.startsWith('te');
    final isHi = lang.startsWith('hi');

    var out = text.replaceAllMapped(_currencyRegex, (m) {
      final numStr = (m.group(1) ?? '0').replaceAll(',', '');
      if (isTe) return '$numStr రూపాయలు';
      if (isHi) return '$numStr रुपये';
      return '$numStr ${numStr == '1' ? 'rupee' : 'rupees'}';
    });
    out = out.replaceAllMapped(
      _groupedNumberRegex,
      (m) => (m.group(1) ?? '').replaceAll(',', ''),
    );

    final unitPatterns = <MapEntry<RegExp, List<String>>>[
      MapEntry(
        RegExp(r'(\d+(?:\.\d+)?)\s*(?:kgs?|kilograms?)\b', caseSensitive: false),
        const [' kilograms', ' किलो', ' కిలోలు'],
      ),
      MapEntry(
        RegExp(r'(\d+(?:\.\d+)?)\s*(?:gms?|grams?)\b', caseSensitive: false),
        const [' grams', ' ग्राम', ' గ్రాములు'],
      ),
      MapEntry(
        RegExp(r'(\d+(?:\.\d+)?)\s*(?:ltrs?|litres?|liters?|l)\b', caseSensitive: false),
        const [' litres', ' लीटर', ' లీటర్లు'],
      ),
      MapEntry(
        RegExp(r'(\d+(?:\.\d+)?)\s*ml\b', caseSensitive: false),
        const [' millilitres', ' मिलीलीटर', ' మిల్లీలీటర్లు'],
      ),
      MapEntry(
        RegExp(r'(\d+(?:\.\d+)?)\s*(?:pcs|pieces?)\b', caseSensitive: false),
        const [' pieces', ' पीस', ' పీసులు'],
      ),
      MapEntry(
        RegExp(r'(\d+(?:\.\d+)?)\s*(?:pkts?|packets?)\b', caseSensitive: false),
        const [' packets', ' पैकेट', ' ప్యాకెట్లు'],
      ),
      MapEntry(
        RegExp(r'(\d+(?:\.\d+)?)\s*(?:doz|dozens?)\b', caseSensitive: false),
        const [' dozen', ' दर्जन', ' డజను'],
      ),
    ];

    final idx = isTe ? 2 : (isHi ? 1 : 0);
    for (final entry in unitPatterns) {
      out = out.replaceAllMapped(entry.key, (m) => '${m.group(1)}${entry.value[idx]}');
    }

    out = out
        .replaceAll(RegExp(r'\bRs\.?\b', caseSensitive: false), isTe ? 'రూపాయలు' : (isHi ? 'रुपये' : 'rupees'))
        .replaceAll(RegExp(r'\s*&\s*'), isTe ? ' మరియు ' : (isHi ? ' और ' : ' and '))
        .replaceAll(RegExp(r'\bUPI\b'), 'U P I')
        .replaceAll(RegExp(r'\s*[·•|]\s*'), ', ')
        .replaceAll('(', ', ')
        .replaceAll(')', '')
        .replaceAll(RegExp(r'\s*,\s*'), ', ')
        .replaceAll(RegExp(r'\s{2,}'), ' ')
        .trim();

    return out;
  }
}
