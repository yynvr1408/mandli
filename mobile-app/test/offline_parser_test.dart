import 'package:flutter_test/flutter_test.dart';
import 'package:mandli_mobile/core/models/mandli_models.dart';
import 'package:mandli_mobile/services/voice/offline_parser.dart';

void main() {
  group('OfflineCommandParser.isCloseVoiceCommand', () {
    test('recognizes English, Hindi, and Telugu close phrases', () {
      expect(OfflineCommandParser.isCloseVoiceCommand('close'), isTrue);
      expect(OfflineCommandParser.isCloseVoiceCommand('Close voice.'), isTrue);
      expect(OfflineCommandParser.isCloseVoiceCommand('बंद करो'), isTrue);
      expect(OfflineCommandParser.isCloseVoiceCommand('క్లోజ్ చెయ్యి!'), isTrue);
      expect(OfflineCommandParser.isCloseVoiceCommand('ఆపు'), isTrue);
    });

    test('does not false-trigger on shop transaction utterances', () {
      expect(
        OfflineCommandParser.isCloseVoiceCommand('Sold 2 kg sugar for 96 rupees'),
        isFalse,
      );
      expect(
        OfflineCommandParser.isCloseVoiceCommand('रमेश को 300 रुपये का उधार'),
        isFalse,
      );
    });
  });

  group('OfflineCommandParser.parse', () {
    const catalog = OfflineCatalogSnapshot(
      shopId: 'sandbox-test123',
      items: [
        OfflineCatalogItem(
          id: 'item-1',
          name: 'Refined Sugar',
          unit: 'kg',
          defaultPricePaise: 4800,
        ),
      ],
      customers: [
        OfflineCatalogCustomer(id: 'cust-1', name: 'Ramesh Kumar'),
      ],
      aliases: [
        OfflineCatalogAlias(
          aliasPhrase: 'cheeni',
          targetType: 'item',
          canonicalValue: 'Refined Sugar',
        ),
      ],
      updatedAt: '2026-11-29T10:00:00Z',
    );

    test('parses sale with learned alias and default unit price', () {
      final cmd = OfflineCommandParser.parse(
        'Sold 2 kg cheeni',
        'en-IN',
        catalog: catalog,
      );
      expect(cmd.intent, 'sale');
      expect(cmd.item, 'Refined Sugar');
      expect(cmd.quantity, 2.0);
      expect(cmd.totalAmountPaise, 9600);
      expect(cmd.missingFields, isEmpty);
    });

    test('parses Hindi credit sale for customer Ramesh', () {
      final cmd = OfflineCommandParser.parse(
        'रमेश को 300 रुपये उधार दिए',
        'hi-IN',
        catalog: catalog,
      );
      expect(cmd.intent, 'credit_sale');
      expect(cmd.customer, 'Ramesh Kumar');
      expect(cmd.totalAmountPaise, 30000);
      expect(cmd.paymentMethod, 'credit');
    });

    test('routes general questions as read-only query_general instead of fake sale', () {
      final cmd = OfflineCommandParser.parse(
        'What is the last transaction sale that we did?',
        'en-IN',
        catalog: catalog,
      );
      expect(cmd.isQuery, isTrue);
      expect(cmd.intent, 'query_general');
    });

    test('parses expense entry', () {
      final cmd = OfflineCommandParser.parse(
        'Spent 150 rupees on transport',
        'en-IN',
      );
      expect(cmd.intent, 'expense');
      expect(cmd.totalAmountPaise, 15000);
    });
  });
}
