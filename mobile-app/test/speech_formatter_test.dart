import 'package:flutter_test/flutter_test.dart';
import 'package:mandli_mobile/core/i18n/speech_formatter.dart';

void main() {
  group('MandliFormatters.formatInr', () {
    test('formats whole and fractional Indian rupee amounts cleanly', () {
      expect(MandliFormatters.formatInr(30000), '₹300');
      expect(MandliFormatters.formatInr(12345600), '₹1,23,456');
      expect(MandliFormatters.formatInr(9650), '₹96.50');
      expect(MandliFormatters.formatInr(0), '₹0');
    });
  });

  group('SpeechFormatter.formatForSpeech', () {
    test('expands English currency, Indian lakhs, and weight units cleanly', () {
      final spoken = SpeechFormatter.formatForSpeech(
        'Cash/UPI Sale · ₹9,200 for 2 kg Sugar',
        'en-IN',
      );
      expect(spoken, 'Cash/U P I Sale, nine thousand two hundred rupees for two kilograms Sugar');
      expect(spoken, isNot(contains('9,200')));

      expect(
        SpeechFormatter.formatForSpeech('Total sales ₹1,25,000 today', 'en-IN'),
        'Total sales one lakh twenty five thousand rupees today',
      );
      expect(
        SpeechFormatter.formatForSpeech('₹7,450', 'en-IN'),
        'seven thousand four hundred and fifty rupees',
      );
      expect(
        SpeechFormatter.formatForSpeech('Call 9912345678', 'en-IN'),
        'Call nine nine one two three four five six seven eight',
      );
    });

    test('converts Hindi numbers (including lakhs, paise, and irregulars), units, and names to Devanagari', () {
      expect(SpeechFormatter.formatForSpeech('₹1', 'hi-IN'), 'एक रुपया');
      expect(
        SpeechFormatter.formatForSpeech('कुल बिक्री ₹9,200', 'hi-IN'),
        'कुल बिक्री नौ हज़ार दो सौ रुपये',
      );
      expect(
        SpeechFormatter.formatForSpeech('₹1,25,000 और ₹89', 'hi-IN'),
        'एक लाख पच्चीस हज़ार रुपये और नवासी रुपये',
      );
      expect(
        SpeechFormatter.formatForSpeech('₹450.50', 'hi-IN'),
        'चार सौ पचास रुपये पचास पैसे',
      );
      final hiMixed = SpeechFormatter.formatForSpeech(
        'UPI पर Ramesh से 3 bags Basmati Rice और ₹500',
        'hi-IN',
      );
      expect(hiMixed, contains('यूपीआई'));
      expect(hiMixed, isNot(contains('U P I')));
      expect(hiMixed, contains('रमेश'));
      expect(hiMixed, contains('तीन बोरियां बासमती चावल'));
      expect(hiMixed, contains('पाँच सौ रुपये'));
    });

    test('converts Telugu numbers, sandhi, half-units, dates, and payment names cleanly', () {
      expect(SpeechFormatter.formatForSpeech('₹1', 'te-IN'), 'ఒక రూపాయి');
      expect(
        SpeechFormatter.formatForSpeech('బిల్లు మొత్తం ₹9,200', 'te-IN'),
        'బిల్లు మొత్తం తొమ్మిది వేల రెండు వందల రూపాయలు',
      );
      expect(
        SpeechFormatter.formatForSpeech('₹1,25,000', 'te-IN'),
        'ఒక లక్ష ఇరవై ఐదు వేల రూపాయలు',
      );
      expect(
        SpeechFormatter.formatForSpeech('₹450.50', 'te-IN'),
        'నాలుగు వందల యాభై రూపాయల యాభై పైసలు',
      );
      final teMixed = SpeechFormatter.formatForSpeech(
        'PhonePe ద్వారా Ramesh నుండి 0.5 kg Sugar · 2 l నూనె',
        'te-IN',
      );
      expect(teMixed, contains('ఫోన్ పే'));
      expect(teMixed, contains('రమేష్'));
      expect(teMixed, contains('అర కిలో చక్కెర'));
      expect(teMixed, contains('రెండు లీటర్లు నూనె'));

      final teTime = SpeechFormatter.formatForSpeech('29 Nov, 10:30 PM', 'te-IN');
      expect(teTime, contains('ఇరవై తొమ్మిది నవంబర్'));
      expect(teTime, contains('రాత్రి పది గంటల ముప్పై నిమిషాలు'));
    });
  });
}
