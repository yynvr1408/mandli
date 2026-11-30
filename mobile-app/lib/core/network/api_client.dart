import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';

import '../models/mandli_models.dart';
import '../storage/local_db.dart';

class ApiException implements Exception {
  ApiException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

class TtsSynthResult {
  const TtsSynthResult({
    required this.available,
    required this.provider,
    this.audioBase64,
    this.mimeType,
    required this.notice,
  });

  final bool available;
  final String provider;
  final String? audioBase64;
  final String? mimeType;
  final String notice;
}

class TranscribeResult {
  const TranscribeResult({
    required this.available,
    required this.provider,
    this.transcript,
    required this.notice,
  });

  final bool available;
  final String provider;
  final String? transcript;
  final String notice;
}

class MandliApiClient {
  MandliApiClient({
    required this._baseUrlProvider,
    required this._shopIdProvider,
    Dio? dio,
  })  : _dio = dio ??
            Dio(
              BaseOptions(
                connectTimeout: const Duration(seconds: 25),
                receiveTimeout: const Duration(seconds: 30),
                headers: const {'Content-Type': 'application/json'},
                responseType: ResponseType.plain,
                validateStatus: (code) => code != null && code < 600,
              ),
            );

  final String Function() _baseUrlProvider;
  final String Function() _shopIdProvider;
  final Dio _dio;

  String get shopId => _shopIdProvider();

  String _url(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    final base = _baseUrlProvider().replaceAll(RegExp(r'/+$'), '');
    return '$base$path';
  }

  dynamic _decodeBody(Response<dynamic> res) {
    final status = res.statusCode ?? 0;
    final contentType = (res.headers.value('content-type') ?? '').toLowerCase();
    final rawText = res.data?.toString() ?? '';

    if (contentType.contains('text/html') || rawText.trimLeft().startsWith('<')) {
      throw ApiException(
        'API returned HTML instead of JSON ($status). Check API_BASE_URL setting.',
        statusCode: status,
      );
    }

    dynamic parsed;
    if (rawText.isNotEmpty) {
      try {
        parsed = jsonDecode(rawText);
      } catch (_) {
        if (status < 200 || status >= 300) {
          throw ApiException('Request failed ($status)', statusCode: status);
        }
        throw ApiException('Server returned invalid JSON.', statusCode: status);
      }
    }

    if (status < 200 || status >= 300) {
      if (parsed is Map<String, dynamic>) {
        final detail = parsed['detail'];
        if (detail is Map<String, dynamic> && detail['message'] != null) {
          throw ApiException(detail['message'].toString(), statusCode: status);
        }
        if (detail != null) {
          throw ApiException(detail.toString(), statusCode: status);
        }
      }
      final reqPath = res.requestOptions.uri.path;
      throw ApiException(
        status == 404
            ? 'Server endpoint not found (404 at $reqPath). Check Settings -> API Base URL.'
            : 'Request failed ($status)',
        statusCode: status,
      );
    }
    return parsed;
  }

  Future<dynamic> _request(
    String method,
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
    CancelToken? cancelToken,
  }) async {
    try {
      final res = await _dio.request<dynamic>(
        _url(path),
        data: data,
        queryParameters: queryParameters,
        options: (options ?? Options()).copyWith(method: method),
        cancelToken: cancelToken,
      );
      return _decodeBody(res);
    } on DioException catch (e) {
      if (e.type == DioExceptionType.cancel) {
        rethrow;
      }
      if (e.response != null) {
        return _decodeBody(e.response!);
      }
      throw ApiException(e.message ?? 'Network connection unavailable');
    }
  }

  Future<Map<String, dynamic>> getHealth() async {
    final data = await _request('GET', '/api/v1/health');
    return (data as Map<String, dynamic>? ?? const {});
  }

  Future<AiStatus> getAiStatus() async {
    final data = await _request('GET', '/api/v1/ai/status');
    return AiStatus.fromJson(data as Map<String, dynamic>? ?? const {});
  }

  Future<VoiceCapabilities> getVoiceCapabilities() async {
    final data = await _request('GET', '/api/v1/voice/capabilities');
    return VoiceCapabilities.fromJson(data as Map<String, dynamic>? ?? const {});
  }

  Future<TtsSynthResult> synthesizeSpeech(
    String text,
    String language, {
    CancelToken? cancelToken,
  }) async {
    final isTelugu = language.toLowerCase().startsWith('te');
    final data = await _request(
      'POST',
      '/api/v1/voice/tts',
      data: {'text': text, 'language': language},
      options: Options(
        receiveTimeout: Duration(seconds: isTelugu ? 26 : 12),
      ),
      cancelToken: cancelToken,
    ) as Map<String, dynamic>;

    return TtsSynthResult(
      available: data['available'] as bool? ?? false,
      provider: (data['provider'] ?? '').toString(),
      audioBase64: data['audio_base64']?.toString(),
      mimeType: data['mime_type']?.toString(),
      notice: (data['notice'] ?? '').toString(),
    );
  }

  Future<TranscribeResult> transcribeAudioBytes(
    Uint8List bytes,
    String filename,
    String language, {
    CancelToken? cancelToken,
  }) async {
    final formData = FormData.fromMap({
      'file': MultipartFile.fromBytes(bytes, filename: filename),
      'language': language,
    });
    final data = await _request(
      'POST',
      '/api/v1/voice/transcribe',
      data: formData,
      options: Options(
        contentType: 'multipart/form-data',
        receiveTimeout: const Duration(seconds: 25),
      ),
      cancelToken: cancelToken,
    ) as Map<String, dynamic>;

    return TranscribeResult(
      available: data['available'] as bool? ?? false,
      provider: (data['provider'] ?? '').toString(),
      transcript: data['transcript']?.toString(),
      notice: (data['notice'] ?? '').toString(),
    );
  }

  Future<Map<String, dynamic>> getShops([String? overrideShopId]) async {
    final data = await _request(
      'GET',
      '/api/v1/shops',
      queryParameters: {'shop_id': overrideShopId ?? shopId},
    );
    return (data as Map<String, dynamic>? ?? const {});
  }

  Future<void> updateShopConfig({
    required String businessType,
    String? defaultLanguage,
  }) async {
    await _request(
      'PATCH',
      '/api/v1/shops/$shopId/config',
      data: {
        'business_type': businessType,
        'default_language': ?defaultLanguage,
      },
    );
  }

  Future<void> resetDemoData() async {
    await _request(
      'POST',
      '/api/v1/shops/reset-demo',
      queryParameters: {'shop_id': shopId},
    );
  }

  Future<DailySummary> getDailySummary() async {
    final data = await _request(
      'GET',
      '/api/v1/reports/daily-summary',
      queryParameters: {'shop_id': shopId},
    );
    return DailySummary.fromJson(data as Map<String, dynamic>? ?? const {});
  }

  Future<({String briefingText, DailySummary summary})> getSpokenBriefing(
    String language,
  ) async {
    final data = await _request(
      'GET',
      '/api/v1/reports/spoken-briefing',
      queryParameters: {'shop_id': shopId, 'language': language},
    ) as Map<String, dynamic>;
    return (
      briefingText: (data['briefing_text'] ?? '').toString(),
      summary: DailySummary.fromJson(
        data['summary'] as Map<String, dynamic>? ?? const {},
      ),
    );
  }

  Future<List<Transaction>> getTransactions({int limit = 150}) async {
    final data = await _request(
      'GET',
      '/api/v1/transactions',
      queryParameters: {'shop_id': shopId, 'limit': limit},
    ) as List<dynamic>;
    return data
        .whereType<Map<String, dynamic>>()
        .map(Transaction.fromJson)
        .toList();
  }

  Future<Transaction> createTransaction({
    required String operationId,
    required String type,
    String? customerId,
    String? customerName,
    required int totalAmountPaise,
    String paymentMethod = 'cash',
    String language = 'en-IN',
    String sourceMode = 'manual',
    String? notes,
  }) async {
    final data = await _request(
      'POST',
      '/api/v1/transactions',
      data: {
        'operation_id': operationId,
        'shop_id': shopId,
        'type': type,
        'customer_id': ?customerId,
        'customer_name': ?customerName,
        'total_amount_paise': totalAmountPaise,
        'payment_method': paymentMethod,
        'language': language,
        'source_mode': sourceMode,
        'notes': ?notes,
        'items': const [],
      },
    ) as Map<String, dynamic>;
    return Transaction.fromJson(data);
  }

  Future<void> reviseTransaction(
    String txId, {
    required String operationId,
    required String reason,
    String? newQuantity,
    int? newTotalAmountPaise,
    String? rawUtterance,
  }) async {
    await _request(
      'POST',
      '/api/v1/transactions/$txId/revise',
      data: {
        'shop_id': shopId,
        'operation_id': operationId,
        'reason': reason,
        'new_quantity': ?newQuantity,
        'new_total_amount_paise': ?newTotalAmountPaise,
        'raw_utterance': ?rawUtterance,
      },
    );
  }

  Future<VoicePipelineResponse> interpretVoice({
    required String utterance,
    required String language,
    String? outputLanguage,
    String processingMode = 'automatic',
    String inputSource = 'online_voice',
    String sessionId = 'mobile-default',
  }) async {
    final data = await _request(
      'POST',
      '/api/v1/voice/interpret',
      data: {
        'shop_id': shopId,
        'session_id': sessionId,
        'utterance': utterance,
        'language': language,
        'output_language': ?outputLanguage,
        'processing_mode': processingMode,
        'input_source': inputSource,
      },
    ) as Map<String, dynamic>;
    return VoicePipelineResponse.fromJson(data);
  }

  Future<VoicePipelineResponse> confirmVoice({
    required String operationId,
    required String commandHash,
    required String decision,
    ExtractedCommand? editedCommand,
    String sessionId = 'mobile-default',
  }) async {
    final editedJson = editedCommand?.toJson();
    final data = await _request(
      'POST',
      '/api/v1/voice/confirm',
      data: {
        'shop_id': shopId,
        'session_id': sessionId,
        'operation_id': operationId,
        'command_hash': commandHash,
        'decision': decision,
        'device_id': 'flutter-mobile',
        'edited_command': ?editedJson,
      },
    ) as Map<String, dynamic>;
    return VoicePipelineResponse.fromJson(data);
  }

  Future<List<Map<String, String>>> getVoiceSamples() async {
    final data = await _request('GET', '/api/v1/voice/samples') as Map<String, dynamic>;
    final list = data['samples'] as List<dynamic>? ?? const [];
    return list
        .whereType<Map<String, dynamic>>()
        .map((e) => {
              'language': (e['language'] ?? '').toString(),
              'label': (e['label'] ?? '').toString(),
              'utterance': (e['utterance'] ?? '').toString(),
            })
        .toList();
  }

  Future<List<Item>> getItems() async {
    final data = await _request(
      'GET',
      '/api/v1/items',
      queryParameters: {'shop_id': shopId},
    ) as List<dynamic>;
    return data.whereType<Map<String, dynamic>>().map(Item.fromJson).toList();
  }

  Future<Item> createItem({
    required String name,
    required String category,
    required String unit,
    required String stockQuantity,
    required String reorderLevel,
    required int defaultPricePaise,
  }) async {
    final data = await _request(
      'POST',
      '/api/v1/items',
      data: {
        'shop_id': shopId,
        'name': name,
        'category': category,
        'unit': unit,
        'stock_quantity': stockQuantity,
        'reorder_level': reorderLevel,
        'default_price_paise': defaultPricePaise,
      },
    ) as Map<String, dynamic>;
    return Item.fromJson(data);
  }

  Future<Item> adjustStock(String itemId, String quantityDelta, String reason) async {
    final data = await _request(
      'POST',
      '/api/v1/inventory/$itemId/adjust',
      data: {
        'shop_id': shopId,
        'quantity_delta': quantityDelta,
        'reason': reason,
      },
    ) as Map<String, dynamic>;
    return Item.fromJson(data);
  }

  Future<List<Map<String, dynamic>>> getMovements() async {
    final data = await _request(
      'GET',
      '/api/v1/inventory/movements',
      queryParameters: {'shop_id': shopId},
    ) as List<dynamic>;
    return data.whereType<Map<String, dynamic>>().toList();
  }

  Future<List<CustomerBalance>> getCustomers() async {
    final data = await _request(
      'GET',
      '/api/v1/customers',
      queryParameters: {'shop_id': shopId},
    ) as List<dynamic>;
    return data
        .whereType<Map<String, dynamic>>()
        .map(CustomerBalance.fromJson)
        .toList();
  }

  Future<CustomerBalance> createCustomer({
    required String name,
    String? phone,
    String? notes,
  }) async {
    final data = await _request(
      'POST',
      '/api/v1/customers',
      data: {
        'shop_id': shopId,
        'name': name,
        'phone': ?phone,
        'notes': ?notes,
      },
    ) as Map<String, dynamic>;
    return CustomerBalance.fromJson(data);
  }

  Future<List<Transaction>> getCustomerTransactions(String customerId) async {
    final data = await _request(
      'GET',
      '/api/v1/customers/$customerId/transactions',
      queryParameters: {'shop_id': shopId},
    ) as List<dynamic>;
    return data
        .whereType<Map<String, dynamic>>()
        .map(Transaction.fromJson)
        .toList();
  }

  Future<List<CustomerBalance>> getDebtors() async {
    final data = await _request(
      'GET',
      '/api/v1/ledger/debtors',
      queryParameters: {'shop_id': shopId},
    ) as List<dynamic>;
    return data
        .whereType<Map<String, dynamic>>()
        .map(CustomerBalance.fromJson)
        .toList();
  }

  Future<Map<String, dynamic>> reconcileLedger() async {
    final data = await _request(
      'GET',
      '/api/v1/ledger/reconcile',
      queryParameters: {'shop_id': shopId},
    );
    return (data as Map<String, dynamic>? ?? const {});
  }

  Future<List<Reminder>> getReminders() async {
    final data = await _request(
      'GET',
      '/api/v1/reminders',
      queryParameters: {'shop_id': shopId},
    ) as List<dynamic>;
    return data.whereType<Map<String, dynamic>>().map(Reminder.fromJson).toList();
  }

  Future<Reminder> createReminder(String customerId, String language) async {
    final data = await _request(
      'POST',
      '/api/v1/reminders',
      data: {'shop_id': shopId, 'customer_id': customerId, 'language': language},
    ) as Map<String, dynamic>;
    return Reminder.fromJson(data);
  }

  Future<Reminder> approveReminder(String reminderId) async {
    final data = await _request(
      'POST',
      '/api/v1/reminders/$reminderId/approve',
      queryParameters: {'shop_id': shopId},
    ) as Map<String, dynamic>;
    return Reminder.fromJson(data);
  }

  Future<Reminder> cancelReminder(String reminderId) async {
    final data = await _request(
      'POST',
      '/api/v1/reminders/$reminderId/cancel',
      queryParameters: {'shop_id': shopId},
    ) as Map<String, dynamic>;
    return Reminder.fromJson(data);
  }

  Future<PaymentsOverview> getPaymentsOverview({String? language}) async {
    final data = await _request(
      'GET',
      '/api/v1/payments/overview',
      queryParameters: {
        'shop_id': shopId,
        'language': ?language,
      },
    ) as Map<String, dynamic>;
    return PaymentsOverview.fromJson(data);
  }

  Future<void> updatePaymentAccount({
    required String provider,
    required String bankName,
    required String accountMasked,
    required String upiId,
    required bool soundboxEnabled,
    required String soundboxLanguage,
  }) async {
    await _request(
      'PUT',
      '/api/v1/payments/account',
      data: {
        'shop_id': shopId,
        'provider': provider,
        'bank_name': bankName,
        'account_masked': accountMasked,
        'upi_id': upiId,
        'soundbox_enabled': soundboxEnabled,
        'soundbox_language': soundboxLanguage,
      },
    );
  }

  Future<Map<String, dynamic>> simulateUpiWebhook({
    required String provider,
    required String payerName,
    String? payerVpa,
    required int amountPaise,
    String? language,
  }) async {
    final data = await _request(
      'POST',
      '/api/v1/payments/upi-webhook',
      data: {
        'shop_id': shopId,
        'is_simulated': true,
        'provider': provider,
        'payer_name': payerName,
        'payer_vpa': ?payerVpa,
        'amount_paise': amountPaise,
        'language': ?language,
      },
    );
    return (data as Map<String, dynamic>? ?? const {});
  }

  Future<void> applyPaymentEvent(
    String eventId, {
    required String applyAs,
    String? customerId,
  }) async {
    await _request(
      'POST',
      '/api/v1/payments/$eventId/apply',
      data: {
        'shop_id': shopId,
        'apply_as': applyAs,
        'customer_id': ?customerId,
      },
    );
  }

  Future<GroupBuyingOverview> getGroupBuying() async {
    final data = await _request(
      'GET',
      '/api/v1/group-buying',
      queryParameters: {'shop_id': shopId},
    ) as Map<String, dynamic>;
    return GroupBuyingOverview.fromJson(data);
  }

  Future<GroupBuyingOverview> toggleGroupApproval(String groupOrderId, bool approve) async {
    final data = await _request(
      'POST',
      '/api/v1/group-buying/$groupOrderId/approval',
      data: {'shop_id': shopId, 'approve': approve},
    ) as Map<String, dynamic>;
    return GroupBuyingOverview.fromJson(data);
  }

  Future<List<DialectAlias>> getDialectAliases() async {
    final data = await _request(
      'GET',
      '/api/v1/dialect-aliases',
      queryParameters: {'shop_id': shopId},
    ) as List<dynamic>;
    return data.whereType<Map<String, dynamic>>().map(DialectAlias.fromJson).toList();
  }

  Future<DialectAlias> addDialectAlias({
    required String aliasPhrase,
    required String targetType,
    required String canonicalValue,
  }) async {
    final data = await _request(
      'POST',
      '/api/v1/dialect-aliases',
      data: {
        'shop_id': shopId,
        'alias_phrase': aliasPhrase,
        'target_type': targetType,
        'canonical_value': canonicalValue,
      },
    ) as Map<String, dynamic>;
    return DialectAlias.fromJson(data);
  }

  Future<void> deleteDialectAlias(String aliasId) async {
    await _request(
      'DELETE',
      '/api/v1/dialect-aliases/$aliasId',
      queryParameters: {'shop_id': shopId},
    );
  }

  Future<Map<String, dynamic>> exportSummary(bool consentGranted) async {
    final data = await _request(
      'POST',
      '/api/v1/reports/export-summary',
      data: {'shop_id': shopId, 'consent_granted': consentGranted},
    );
    return (data as Map<String, dynamic>? ?? const {});
  }

  Future<Map<String, String>> translateTexts(List<String> texts, String targetLocale) async {
    final data = await _request(
      'POST',
      '/api/v1/i18n/translate',
      data: {'texts': texts, 'target_locale': targetLocale},
    ) as Map<String, dynamic>;
    final raw = data['translations'] as Map<String, dynamic>? ?? const {};
    return raw.map((k, v) => MapEntry(k, v.toString()));
  }

  Future<void> refreshOfflineCatalog() async {
    try {
      final results = await Future.wait([
        getItems(),
        getCustomers(),
        getDialectAliases(),
      ]);
      final items = results[0] as List<Item>;
      final customers = results[1] as List<CustomerBalance>;
      final aliases = results[2] as List<DialectAlias>;

      await LocalDatabase.instance.saveCatalog(
        OfflineCatalogSnapshot(
          shopId: shopId,
          items: items
              .map((it) => OfflineCatalogItem(
                    id: it.id,
                    name: it.name,
                    unit: it.unit,
                    defaultPricePaise: it.defaultPricePaise,
                  ))
              .toList(),
          customers: customers
              .map((c) => OfflineCatalogCustomer(id: c.id, name: c.name))
              .toList(),
          aliases: aliases
              .map((a) => OfflineCatalogAlias(
                    aliasPhrase: a.aliasPhrase,
                    targetType: a.targetType,
                    canonicalValue: a.canonicalValue,
                  ))
              .toList(),
          updatedAt: DateTime.now().toUtc().toIso8601String(),
        ),
      );
    } catch (_) {
      // Offline mode safely skips cache refresh
    }
  }

  Future<({int synced, int failed})> syncOfflineQueue() async {
    final pending = await LocalDatabase.instance.listPendingOperations();
    if (pending.isEmpty) return (synced: 0, failed: 0);

    final data = await _request(
      'POST',
      '/api/v1/sync/batch',
      data: {
        'shop_id': shopId,
        'operations': pending.map((e) => e.toSyncPayload()).toList(),
      },
    ) as Map<String, dynamic>;

    var synced = 0;
    var failed = 0;
    final list = data['results'] as List<dynamic>? ?? const [];
    for (final row in list.whereType<Map<String, dynamic>>()) {
      final opId = (row['operation_id'] ?? '').toString();
      if (row['status'] == 'synced') {
        await LocalDatabase.instance.removePendingOperation(opId);
        synced += 1;
      } else {
        failed += 1;
      }
    }
    return (synced: synced, failed: failed);
  }
}
