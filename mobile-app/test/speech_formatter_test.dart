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
    test('expands English currency and weight units naturally', () {
      final spoken = SpeechFormatter.formatForSpeech(
        'Cash/UPI Sale · ₹300 for 2 kg Sugar',
        'en-IN',
      );
      expect(spoken, 'Cash/U P I Sale, 300 rupees for 2 kilograms Sugar');
    });

    test('expands Hindi currency and units naturally', () {
      final spoken = SpeechFormatter.formatForSpeech(
        'रमेश को ₹500 रुपये और 5 kg चावल उधार',
        'hi-IN',
      );
      expect(spoken, contains('500 रुपये'));
      expect(spoken, contains('5 किलो'));
    });

    test('expands Telugu currency and units naturally', () {
      final spoken = SpeechFormatter.formatForSpeech(
        'ఈరోజు అమ్మకం ₹250 · 2 l నూనె',
        'te-IN',
      );
      expect(spoken, contains('250 రూపాయలు'));
      expect(spoken, contains('2 లీటర్లు'));
    });
  });
}
