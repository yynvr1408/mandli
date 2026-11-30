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

/// Converts currency marks, Indian lakh/crore numerals, quantities, dates/times,
/// payment acronyms, and mixed Latin tokens into fluent Telugu/Hindi/Indian-English speech.
class SpeechFormatter {
  SpeechFormatter._();

  static const List<String> _en0To19 = [
    'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
  ];
  static const Map<int, String> _enTens = {
    20: 'twenty', 30: 'thirty', 40: 'forty', 50: 'fifty',
    60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety',
  };

  static const List<String> _hi0To99 = [
    'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ',
    'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
    'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस',
    'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
    'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास',
    'पचास', 'इक्यावन', 'बावन', 'तिरपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
    'साठ', 'इकसठ', 'बासठ', 'तिरसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर',
    'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनासी',
    'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अठासी', 'नवासी',
    'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
  ];

  static const List<String> _teUnits = [
    'సున్నా', 'ఒకటి', 'రెండు', 'మూడు', 'నాలుగు', 'ఐదు', 'ఆరు', 'ఏడు', 'ఎనిమిది', 'తొమ్మిది',
    'పది', 'పదకొండు', 'పన్నెండు', 'పదమూడు', 'పద్నాలుగు', 'పదిహేను', 'పదహారు', 'పదిహేడు', 'పద్దెనిమిది', 'పంతొమ్మిది',
  ];

  static const Map<int, String> _teTens = {
    20: 'ఇరవై',
    30: 'ముప్పై',
    40: 'నలభై',
    50: 'యాభై',
    60: 'అరవై',
    70: 'డెబ్బై',
    80: 'ఎనభై',
    90: 'తొంభై',
  };

  static const Map<String, String> _hiTermMap = {
    'upi': 'यूपीआई',
    'otp': 'ओटीपी',
    'pdf': 'पीडीएफ',
    'qr': 'क्यूआर',
    'utr': 'यूटीआर',
    'sms': 'एसएमएस',
    'phonepe': 'फ़ोनपे',
    'gpay': 'गूगल पे',
    'google pay': 'गूगल पे',
    'paytm': 'पेटीएम',
    'bhim': 'भीम',
    'whatsapp': 'व्हाट्सएप',
    'mandli': 'मंडली',
    'kirana': 'किराना',
    'general store': 'जनरल स्टोर',
    'all upi apps': 'सभी यूपीआई ऐप',
    'cash': 'नकद',
    'credit': 'उधार',
    'ramesh': 'रमेश',
    'suresh': 'सुरेश',
    'reddy': 'रेड्डी',
    'lakshmi': 'लक्ष्मी',
    'sri': 'श्री',
    'balaji': 'बालाजी',
    'deccan': 'डेक्कन',
    'devi': 'देवी',
    'anil': 'अनिल',
    'kumar': 'कुमार',
    'meena': 'मीना',
    'kumari': 'कुमारी',
    'venkatesh': 'वेंकटेश',
    'rao': 'राव',
    'priya': 'प्रिया',
    'sharma': 'शर्मा',
    'kiran': 'किरण',
    'babu': 'बाबू',
    'srinivas': 'श्रीनिवास',
    'goud': 'गौड़',
    'padma': 'पद्मा',
    'rani': 'रानी',
    'mahesh': 'महेश',
    'yadav': 'यादव',
    'farida': 'फ़रीदा',
    'begum': 'बेगम',
    'naveen': 'नवीन',
    'gupta': 'गुप्ता',
    'swathi': 'स्वाति',
    'harish': 'हरीश',
    'chandra': 'चंद्रा',
    'sona masoori rice': 'सोना मसूरी चावल',
    'basmati rice': 'बासमती चावल',
    'wheat flour (atta)': 'गेहूं का आटा',
    'toor dal': 'अरहर दाल',
    'moong dal': 'मूंग दाल',
    'chana dal': 'चना दाल',
    'urad dal': 'उड़द दाल',
    'refined sugar': 'चीनी',
    'sugar': 'चीनी',
    'jaggery (gur)': 'गुड़',
    'iodized salt': 'नमक',
    'sunflower cooking oil': 'सूरजमुखी खाने का तेल',
    'groundnut oil': 'मूंगफली तेल',
    'cow ghee': 'गाय का घी',
    'mustard oil': 'सरसों का तेल',
    'fresh milk': 'ताज़ा दूध',
    'curd cup': 'दही',
    'tea powder': 'चाय पत्ती',
    'instant coffee': 'कॉफी पाउडर',
    'parle-g biscuits': 'पारले-जी बिस्कुट',
    'marie gold biscuits': 'मारी गोल्ड बिस्कुट',
    'turmeric powder': 'हल्दी पाउडर',
    'red chilli powder': 'लाल मिर्च पाउडर',
    'assorted groceries': 'किराना सामान',
  };

  static const Map<String, String> _teTermMap = {
    'upi': 'యూపీఐ',
    'otp': 'ఓటీపీ',
    'pdf': 'పీడీఎఫ్',
    'qr': 'క్యూఆర్',
    'utr': 'యూటీఆర్',
    'sms': 'ఎస్ఎంఎస్',
    'phonepe': 'ఫోన్ పే',
    'gpay': 'గూగుల్ పే',
    'google pay': 'గూగుల్ పే',
    'paytm': 'పేటీఎం',
    'bhim': 'భీమ్',
    'whatsapp': 'వాట్సాప్',
    'mandli': 'మండ్లీ',
    'kirana': 'కిరాణా',
    'general store': 'జనరల్ స్టోర్',
    'all upi apps': 'అన్ని యూపీఐ యాప్స్',
    'cash': 'నగదు',
    'credit': 'బాకీ',
    'ramesh': 'రమేష్',
    'suresh': 'సురేష్',
    'reddy': 'రెడ్డి',
    'lakshmi': 'లక్ష్మి',
    'sri': 'శ్రీ',
    'balaji': 'బాలాజీ',
    'deccan': 'డెక్కన్',
    'devi': 'దేవి',
    'anil': 'అనిల్',
    'kumar': 'కుమార్',
    'meena': 'మీనా',
    'kumari': 'కుమారి',
    'venkatesh': 'వెంకటేష్',
    'rao': 'రావు',
    'priya': 'ప్రియా',
    'sharma': 'శర్మ',
    'kiran': 'కిరణ్',
    'babu': 'బాబు',
    'srinivas': 'శ్రీనివాస్',
    'goud': 'గౌడ్',
    'padma': 'పద్మ',
    'rani': 'రాణి',
    'mahesh': 'మహేష్',
    'yadav': 'యాదవ్',
    'farida': 'ఫరీదా',
    'begum': 'బేగం',
    'naveen': 'నవీన్',
    'gupta': 'గుప్తా',
    'swathi': 'స్వాతి',
    'harish': 'హరీష్',
    'chandra': 'చంద్ర',
    'sona masoori rice': 'సోనా మసూరి బియ్యం',
    'basmati rice': 'బాస్మతి బియ్యం',
    'wheat flour (atta)': 'గోధుమ పిండి',
    'toor dal': 'కందిపప్పు',
    'moong dal': 'పెసరపప్పు',
    'chana dal': 'శనగపప్పు',
    'urad dal': 'మినప్పప్పు',
    'refined sugar': 'చక్కెర',
    'sugar': 'చక్కెర',
    'jaggery (gur)': 'బెల్లం',
    'iodized salt': 'ఉప్పు',
    'sunflower cooking oil': 'వంట నూనె',
    'groundnut oil': 'వేరుశనగ నూనె',
    'cow ghee': 'ఆవు నెయ్యి',
    'mustard oil': 'ఆవాల నూనె',
    'fresh milk': 'తాజా పాలు',
    'curd cup': 'పెరుగు కప్పు',
    'tea powder': 'టీ పొడి',
    'instant coffee': 'కాఫీ పొడి',
    'parle-g biscuits': 'పార్లే జీ బిస్కెట్లు',
    'marie gold biscuits': 'మేరీ గోల్డ్ బిస్కెట్లు',
    'turmeric powder': 'పసుపు',
    'red chilli powder': 'కారం',
    'assorted groceries': 'కిరాణా సరుకులు',
  };

  static const Map<String, List<String>> _months = {
    'jan': ['January', 'जनवरी', 'జనవరి'],
    'feb': ['February', 'फ़रवरी', 'ఫిబ్రవరి'],
    'mar': ['March', 'मार्च', 'మార్చి'],
    'apr': ['April', 'अप्रैल', 'ఏప్రిల్'],
    'may': ['May', 'मई', 'మే'],
    'jun': ['June', 'जून', 'జూన్'],
    'jul': ['July', 'जुलाई', 'జులై'],
    'aug': ['August', 'अगस्त', 'ఆగస్టు'],
    'sep': ['September', 'सितंबर', 'సెప్టెంబర్'],
    'sept': ['September', 'सितंबर', 'సెప్టెంబర్'],
    'oct': ['October', 'अक्टूबर', 'అక్టోబర్'],
    'nov': ['November', 'नवंबर', 'నవంబర్'],
    'dec': ['December', 'दिसंबर', 'డిసెంబర్'],
  };

  static const List<String> _monthKeys = [
    '', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'
  ];

  static String intToHindi(int n) {
    if (n < 0) return 'माइनस ${intToHindi(-n)}';
    if (n < 100) return _hi0To99[n];
    if (n > 999999999) {
      return n.toString().split('').map((d) => _hi0To99[int.parse(d)]).join(' ');
    }
    final parts = <String>[];
    var rem = n;
    final crore = rem ~/ 10000000;
    rem %= 10000000;
    if (crore > 0) parts.add('${intToHindi(crore)} करोड़');
    final lakh = rem ~/ 100000;
    rem %= 100000;
    if (lakh > 0) parts.add('${intToHindi(lakh)} लाख');
    final thousand = rem ~/ 1000;
    rem %= 1000;
    if (thousand > 0) parts.add('${intToHindi(thousand)} हज़ार');
    final hundred = rem ~/ 100;
    rem %= 100;
    if (hundred > 0) parts.add('${_hi0To99[hundred]} सौ');
    if (rem > 0) parts.add(_hi0To99[rem]);
    return parts.join(' ');
  }

  static String intToTelugu(int n, {bool beforeNoun = false, bool adj = false}) {
    if (n < 0) return 'మైనస్ ${intToTelugu(-n, beforeNoun: beforeNoun, adj: adj)}';
    if (n == 0) return _teUnits[0];
    if (n == 1) return (beforeNoun || adj) ? 'ఒక' : 'ఒకటి';
    if (n < 20) return _teUnits[n];
    if (n < 100) {
      final tens = (n ~/ 10) * 10;
      final unit = n % 10;
      if (unit == 0) return _teTens[tens]!;
      final unitWord = (unit == 1 && adj) ? 'ఒక' : _teUnits[unit];
      return '${_teTens[tens]} $unitWord';
    }
    if (n > 999999999) {
      return n.toString().split('').map((d) => _teUnits[int.parse(d)]).join(' ');
    }
    if (n < 1000) {
      final h = n ~/ 100;
      final rem = n % 100;
      if (h == 1) {
        return rem == 0 ? 'వంద' : 'నూట ${intToTelugu(rem, beforeNoun: beforeNoun, adj: adj)}';
      }
      if (rem == 0) return '${_teUnits[h]} ${(beforeNoun || adj) ? 'వందల' : 'వందలు'}';
      return '${_teUnits[h]} వందల ${intToTelugu(rem, beforeNoun: beforeNoun, adj: adj)}';
    }
    if (n < 100000) {
      final k = n ~/ 1000;
      final rem = n % 1000;
      if (k == 1) {
        return rem == 0 ? 'వెయ్యి' : 'వెయ్యి ${intToTelugu(rem, beforeNoun: beforeNoun, adj: adj)}';
      }
      final kw = intToTelugu(k, adj: true);
      if (rem == 0) return '$kw ${(beforeNoun || adj) ? 'వేల' : 'వేలు'}';
      return '$kw వేల ${intToTelugu(rem, beforeNoun: beforeNoun, adj: adj)}';
    }
    if (n < 10000000) {
      final lakh = n ~/ 100000;
      final rem = n % 100000;
      if (lakh == 1) {
        return rem == 0 ? 'ఒక లక్ష' : 'ఒక లక్ష ${intToTelugu(rem, beforeNoun: beforeNoun, adj: adj)}';
      }
      final lw = intToTelugu(lakh, adj: true);
      if (rem == 0) return '$lw ${(beforeNoun || adj) ? 'లక్షల' : 'లక్షలు'}';
      return '$lw లక్షల ${intToTelugu(rem, beforeNoun: beforeNoun, adj: adj)}';
    }
    final crore = n ~/ 10000000;
    final rem = n % 10000000;
    if (crore == 1) {
      return rem == 0 ? 'ఒక కోటి' : 'ఒక కోటి ${intToTelugu(rem, beforeNoun: beforeNoun, adj: adj)}';
    }
    final cw = intToTelugu(crore, adj: true);
    if (rem == 0) return '$cw ${(beforeNoun || adj) ? 'కోట్ల' : 'కోట్లు'}';
    return '$cw కోట్ల ${intToTelugu(rem, beforeNoun: beforeNoun, adj: adj)}';
  }

  static String _intToEnIndian(int n) {
    if (n < 0) return 'minus ${_intToEnIndian(-n)}';
    if (n > 999999999) {
      return n.toString().split('').map((d) => _en0To19[int.parse(d)]).join(' ');
    }
    if (n < 1000) return _enUnderThousand(n);
    final parts = <String>[];
    var rem = n;
    final crore = rem ~/ 10000000;
    rem %= 10000000;
    if (crore > 0) parts.add('${_enUnderThousand(crore)} crore');
    final lakh = rem ~/ 100000;
    rem %= 100000;
    if (lakh > 0) parts.add('${_enUnderThousand(lakh)} lakh');
    final thousand = rem ~/ 1000;
    rem %= 1000;
    if (thousand > 0) parts.add('${_enUnderThousand(thousand)} thousand');
    if (rem > 0) parts.add(_enUnderThousand(rem));
    return parts.join(' ');
  }

  static String _enUnderThousand(int n) {
    if (n < 20) return _en0To19[n];
    if (n < 100) {
      final tens = (n ~/ 10) * 10;
      final unit = n % 10;
      return unit == 0 ? _enTens[tens]! : '${_enTens[tens]} ${_en0To19[unit]}';
    }
    final hundreds = n ~/ 100;
    final rem = n % 100;
    return rem == 0
        ? '${_en0To19[hundreds]} hundred'
        : '${_en0To19[hundreds]} hundred and ${_enUnderThousand(rem)}';
  }

  static String _numberStrToWords(String rawNum, int langIdx, {bool beforeNoun = false}) {
    final clean = rawNum.replaceAll(',', '').trim();
    if (clean.isEmpty) return rawNum;
    if (clean.contains('.')) {
      final dot = clean.indexOf('.');
      final intVal = int.tryParse(clean.substring(0, dot)) ?? 0;
      final fracTrimmed = clean.substring(dot + 1).replaceAll(RegExp(r'0+$'), '');
      if (fracTrimmed.isEmpty) return _numberStrToWords('$intVal', langIdx, beforeNoun: beforeNoun);
      if (langIdx == 2) {
        if (intVal == 0 && fracTrimmed == '5' && beforeNoun) return 'అర';
        final head = intToTelugu(intVal);
        final tail = fracTrimmed.split('').map((d) => _teUnits[int.tryParse(d) ?? 0]).join(' ');
        return '$head పాయింట్ $tail'.trim();
      }
      if (langIdx == 1) {
        if (intVal == 0 && fracTrimmed == '5' && beforeNoun) return 'आधा';
        final head = intToHindi(intVal);
        final tail = fracTrimmed.split('').map((d) => _hi0To99[int.tryParse(d) ?? 0]).join(' ');
        return '$head दशमलव $tail'.trim();
      }
      if (langIdx == 0) {
        if (intVal == 0 && fracTrimmed == '5' && beforeNoun) return 'half';
        final head = _intToEnIndian(intVal);
        final tail = fracTrimmed.split('').map((d) => _en0To19[int.tryParse(d) ?? 0]).join(' ');
        return '$head point $tail'.trim();
      }
      return clean;
    }
    final val = int.tryParse(clean);
    if (val == null) return clean;
    if (langIdx == 2) return intToTelugu(val, beforeNoun: beforeNoun);
    if (langIdx == 1) return intToHindi(val);
    return _intToEnIndian(val);
  }

  static String _formatCurrencyPhrase(String sign, String rawNum, int langIdx, {bool tePossessive = false}) {
    final clean = rawNum.replaceAll(',', '').trim();
    final parts = clean.split('.');
    final rupees = int.tryParse(parts[0]) ?? 0;
    final fracStr = parts.length > 1 ? parts[1] : '';
    final paise = fracStr.isNotEmpty ? (int.tryParse('${fracStr}00'.substring(0, 2)) ?? 0) : 0;
    final minus = sign == '-' ? (langIdx == 2 ? 'మైనస్ ' : (langIdx == 1 ? 'माइनस ' : 'minus ')) : '';

    if (langIdx == 2) {
      if (rupees == 0 && paise > 0) {
        return '$minus${intToTelugu(paise, beforeNoun: true)} ${paise == 1 ? 'పైసా' : 'పైసలు'}';
      }
      final rUnit = (tePossessive || paise > 0) ? 'రూపాయల' : (rupees == 1 ? 'రూపాయి' : 'రూపాయలు');
      var res = '$minus${intToTelugu(rupees, beforeNoun: true)} $rUnit';
      if (paise > 0) {
        res += ' ${intToTelugu(paise, beforeNoun: true)} ${paise == 1 ? 'పైసా' : 'పైసలు'}';
      }
      return res;
    }

    if (langIdx == 1) {
      if (rupees == 0 && paise > 0) {
        return '$minus${intToHindi(paise)} ${paise == 1 ? 'पैसा' : 'पैसे'}';
      }
      var res = '$minus${intToHindi(rupees)} ${rupees == 1 ? 'रुपया' : 'रुपये'}';
      if (paise > 0) {
        res += ' ${intToHindi(paise)} ${paise == 1 ? 'पैसा' : 'पैसे'}';
      }
      return res;
    }

    if (rupees == 0 && paise > 0) {
      return '$minus${_intToEnIndian(paise)} ${paise == 1 ? 'paisa' : 'paise'}';
    }
    final rWord = _intToEnIndian(rupees);
    var res = '$minus$rWord ${rupees == 1 && paise == 0 ? 'rupee' : 'rupees'}';
    if (paise > 0) {
      res += ' and ${_intToEnIndian(paise)} ${paise == 1 ? 'paisa' : 'paise'}';
    }
    return res;
  }

  static String _replaceDatesAndTimes(String text, int langIdx) {
    var out = text.replaceAllMapped(RegExp(r'\b(\d{4})-(\d{2})-(\d{2})\b'), (m) {
      final mo = int.tryParse(m.group(2) ?? '0') ?? 0;
      if (mo >= 1 && mo <= 12) {
        final d = int.tryParse(m.group(3) ?? '1') ?? 1;
        return '$d ${_months[_monthKeys[mo]]![langIdx]} ${m.group(1)}';
      }
      return m.group(0) ?? '';
    });

    if (langIdx > 0) {
      for (final entry in _months.entries) {
        out = out.replaceAll(RegExp('\\b${entry.key}\\b', caseSensitive: false), entry.value[langIdx]);
      }
    }

    return out.replaceAllMapped(
      RegExp(r'\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?\b', caseSensitive: false),
      (m) {
        if (langIdx == 0) return m.group(0) ?? '';
        final hr = int.tryParse(m.group(1) ?? '0') ?? 0;
        final mn = int.tryParse(m.group(2) ?? '0') ?? 0;
        final ampm = (m.group(3) ?? '').toUpperCase();
        var hr24 = hr;
        if (ampm == 'PM' && hr < 12) hr24 += 12;
        if (ampm == 'AM' && hr == 12) hr24 = 0;

        if (langIdx == 2) {
          final period = ampm.isEmpty
              ? ''
              : (hr24 >= 20 || hr24 < 4)
                  ? 'రాత్రి '
                  : (hr24 < 12 ? 'ఉదయం ' : (hr24 < 16 ? 'మధ్యాహ్నం ' : 'సాయంత్రం '));
          return mn == 0 ? '$period$hr గంటలు' : '$period$hr గంటల $mn నిమిషాలు';
        }
        final periodHi = ampm.isEmpty
            ? ''
            : (hr24 >= 20 || hr24 < 4)
                ? 'रात '
                : (hr24 < 12 ? 'सुबह ' : (hr24 < 17 ? 'दोपहर ' : 'शाम '));
        return mn == 0 ? '$periodHi$hr बजे' : '$periodHi$hr बजकर $mn मिनट';
      },
    );
  }

  static final RegExp _prefixCurrencyRegex = RegExp(
    r'(?:(-)\s*)?(?:₹|rs\.?|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)(?:\s*/-)?',
    caseSensitive: false,
  );
  static final RegExp _suffixCurrencyRegex = RegExp(
    r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(rupees?|rs\.?|रुपये|रुपए|रुपया|రూపాయలు|రూపాయల|రూపాయి)(?!\w)',
    caseSensitive: false,
    unicode: true,
  );
  static final RegExp _groupedNumberRegex = RegExp(r'\b(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)\b');

  static String formatForSpeech(String text, String locale) {
    final lang = locale.toLowerCase();
    final langIdx = lang.startsWith('te') ? 2 : (lang.startsWith('hi') ? 1 : 0);

    var out = text
        .replaceAll('…', ', ')
        .replaceAll('...', ', ')
        .replaceAll(RegExp(r'[*_`#✓]+'), '')
        .replaceAll(RegExp(r'\((?:Demo|Simulated)\)', caseSensitive: false), '');

    out = _replaceDatesAndTimes(out, langIdx);

    out = out.replaceAllMapped(
      RegExp(r'(?:\+\d{1,3}[\s-]?)?\b\d{5}[\s-]\d{5}\b|\b\d{10,}\b'),
      (m) {
        final table = langIdx == 2 ? _teUnits : langIdx == 1 ? _hi0To99 : _en0To19;
        return (m.group(0) ?? '')
            .replaceAll(RegExp(r'\D'), '')
            .split('')
            .map((d) => table[int.parse(d)])
            .join(' ');
      },
    );

    out = out.replaceAllMapped(
      _prefixCurrencyRegex,
      (m) => _formatCurrencyPhrase(m.group(1) ?? '', m.group(2) ?? '0', langIdx),
    );
    out = out.replaceAllMapped(
      _suffixCurrencyRegex,
      (m) => _formatCurrencyPhrase(
        '',
        m.group(1) ?? '0',
        langIdx,
        tePossessive: m.group(2) == 'రూపాయల',
      ),
    );

    final unitDefs = <({RegExp pat, List<String> en, List<String> hi, List<String> te})>[
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:kgs?|kilograms?|కిలోలు|కిలోల|కిలో|కేజీలు|కేజీ|किलोग्राम|किलो)\b', caseSensitive: false, unicode: true), en: const ['kilogram', 'kilograms'], hi: const ['किलो', 'किलो'], te: const ['కిలో', 'కిలోలు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:gms?|grams?|గ్రాములు|గ్రాము|గ్రా|ग्राम)\b', caseSensitive: false, unicode: true), en: const ['gram', 'grams'], hi: const ['ग्राम', 'ग्राम'], te: const ['గ్రాము', 'గ్రాములు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:ltrs?|litres?|liters?|l|లీటర్లు|లీటర్ల|లీటర్|లీ|लीटर)\b', caseSensitive: false, unicode: true), en: const ['litre', 'litres'], hi: const ['लीटर', 'लीटर'], te: const ['లీటర్', 'లీటర్లు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:ml|millilitres?|milliliters?|మిల్లీలీటర్లు|మిల్లీలీటర్|मिलीलीटर)\b', caseSensitive: false, unicode: true), en: const ['millilitre', 'millilitres'], hi: const ['मिलीलीटर', 'मिलीलीटर'], te: const ['మిల్లీలీటర్', 'మిల్లీలీటర్లు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:pcs|pc|pieces?|పీసులు|పీసు|పీస్|पीस|नग)\b', caseSensitive: false, unicode: true), en: const ['piece', 'pieces'], hi: const ['पीस', 'पीस'], te: const ['పీసు', 'పీసులు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:pkts?|packets?|packs?|pack|ప్యాకెట్లు|ప్యాకెట్ల|ప్యాకెట్|पैकेट)\b', caseSensitive: false, unicode: true), en: const ['packet', 'packets'], hi: const ['पैकेट', 'पैकेट'], te: const ['ప్యాకెట్', 'ప్యాకెట్లు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:bags?|బస్తాలు|బస్తాల|బస్తా|बोरियां|बोरी)\b', caseSensitive: false, unicode: true), en: const ['bag', 'bags'], hi: const ['बोरी', 'बोरियां'], te: const ['బస్తా', 'బస్తాలు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:bottles?|బాటిళ్లు|బాటిళ్ళు|బాటిల్|बोतलें|बोतल)\b', caseSensitive: false, unicode: true), en: const ['bottle', 'bottles'], hi: const ['बोतल', 'बोतलें'], te: const ['బాటిల్', 'బాటిళ్లు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:boxes|box|బాక్సులు|బాక్స్|डिब्बे|डिब्बा)\b', caseSensitive: false, unicode: true), en: const ['box', 'boxes'], hi: const ['डिब्बा', 'डिब्बे'], te: const ['బాక్స్', 'బాక్సులు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:doz|dozens?|డజన్లు|డజను|दर्जन)\b', caseSensitive: false, unicode: true), en: const ['dozen', 'dozen'], hi: const ['दर्जन', 'दर्जन'], te: const ['డజను', 'డజన్లు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:mtrs?|meters?|metres?|మీటర్లు|మీటర్|मीटर)\b', caseSensitive: false, unicode: true), en: const ['meter', 'meters'], hi: const ['मीटर', 'मीटर'], te: const ['మీటర్', 'మీటర్లు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:sets?|సెట్లు|సెట్|सेट)\b', caseSensitive: false, unicode: true), en: const ['set', 'sets'], hi: const ['सेट', 'सेट'], te: const ['సెట్', 'సెట్లు']),
      (pat: RegExp(r'(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:rolls?|రోల్స్|రోల్|रोल)\b', caseSensitive: false, unicode: true), en: const ['roll', 'rolls'], hi: const ['रोल', 'रोल'], te: const ['రోల్', 'రోల్స్']),
    ];

    for (final u in unitDefs) {
      out = out.replaceAllMapped(u.pat, (m) {
        final cleanQ = (m.group(1) ?? '1').replaceAll(',', '');
        final isSingular = double.tryParse(cleanQ) == 1.0 || cleanQ == '0.5';
        final forms = langIdx == 2 ? u.te : (langIdx == 1 ? u.hi : u.en);
        final unitWord = isSingular ? forms[0] : forms[1];
        if (langIdx > 0) {
          return '${_numberStrToWords(cleanQ, langIdx, beforeNoun: true)} $unitWord';
        }
        return '${_numberStrToWords(cleanQ, 0, beforeNoun: true)} $unitWord';
      });
    }

    if (langIdx == 2) {
      out = out
          .replaceAll(RegExp(r'\bRs\.?\b', caseSensitive: false), 'రూపాయలు')
          .replaceAll(RegExp(r'\s*&\s*'), ' మరియు ')
          .replaceAll('%', ' శాతం');
    } else if (langIdx == 1) {
      out = out
          .replaceAll(RegExp(r'\bRs\.?\b', caseSensitive: false), 'रुपये')
          .replaceAll(RegExp(r'\s*&\s*'), ' और ')
          .replaceAll('%', ' प्रतिशत');
    } else {
      out = out
          .replaceAll(RegExp(r'\bRs\.?\b', caseSensitive: false), 'rupees')
          .replaceAll(RegExp(r'\s*&\s*'), ' and ')
          .replaceAll('%', ' percent')
          .replaceAll(RegExp(r'\bUPI\b'), 'U P I');
    }

    if (langIdx > 0) {
      final termMap = langIdx == 2 ? _teTermMap : _hiTermMap;
      final keys = termMap.keys.toList()..sort((a, b) => b.length.compareTo(a.length));
      for (final src in keys) {
        out = out.replaceAll(
          RegExp('\\b${RegExp.escape(src)}\\b', caseSensitive: false),
          termMap[src]!,
        );
      }
      final slashWord = langIdx == 2 ? ' లేదా ' : ' या ';
      out = out.replaceAllMapped(
        RegExp(r'([\p{L}\p{M}])\s*/\s*([\p{L}\p{M}])', unicode: true),
        (m) => '${m.group(1)}$slashWord${m.group(2)}',
      );
    }

    out = out.replaceAllMapped(
      _groupedNumberRegex,
      (m) => (m.group(1) ?? '').replaceAll(',', ''),
    );
    out = out.replaceAllMapped(
      RegExp(r'\b(\d+(?:\.\d+)?)\b'),
      (m) => _numberStrToWords(m.group(1) ?? '', langIdx),
    );

    return out
        .replaceAll(RegExp(r'\s*[·•|—–;]\s*'), ', ')
        .replaceAll('(', ', ')
        .replaceAll(')', ', ')
        .replaceAll(RegExp(r'\s*,\s*(?:,\s*)+'), ', ')
        .replaceAll(RegExp(r'\s*,\s*'), ', ')
        .replaceAll(RegExp(r'\s{2,}'), ' ')
        .replaceAll(RegExp(r'^[\s,]+|[\s,]+$'), '');
  }
}
