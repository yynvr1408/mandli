double _asDouble(dynamic v, [double fallback = 0]) {
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v) ?? fallback;
  return fallback;
}

int _asInt(dynamic v, [int fallback = 0]) {
  if (v is int) return v;
  if (v is num) return v.round();
  if (v is String) return int.tryParse(v) ?? double.tryParse(v)?.round() ?? fallback;
  return fallback;
}

int? _asNullableInt(dynamic v) {
  if (v == null) return null;
  if (v is int) return v;
  if (v is num) return v.round();
  if (v is String) return int.tryParse(v) ?? double.tryParse(v)?.round();
  return null;
}

double? _asNullableDouble(dynamic v) {
  if (v == null) return null;
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}

class ConfidenceBreakdown {
  const ConfidenceBreakdown({
    required this.speechRecognition,
    required this.intent,
    required this.entityExtraction,
    required this.source,
  });

  final double? speechRecognition;
  final double intent;
  final double entityExtraction;
  final String source;

  factory ConfidenceBreakdown.fromJson(Map<String, dynamic> json) {
    return ConfidenceBreakdown(
      speechRecognition: _asNullableDouble(json['speech_recognition']),
      intent: _asDouble(json['intent'], 0.8),
      entityExtraction: _asDouble(json['entity_extraction'], 0.8),
      source: (json['source'] ?? 'deterministic').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'speech_recognition': speechRecognition,
        'intent': intent,
        'entity_extraction': entityExtraction,
        'source': source,
      };
}

class ExtractedCommand {
  const ExtractedCommand({
    required this.intent,
    required this.language,
    this.customer,
    this.supplier,
    this.item,
    this.quantity,
    this.unit,
    this.unitPricePaise,
    this.totalAmountPaise,
    required this.paymentMethod,
    this.notes,
    this.targetTransactionId,
    this.aliasPhrase,
    this.targetType,
    this.canonicalValue,
    required this.confidence,
    required this.missingFields,
    required this.requiresConfirmation,
    required this.isQuery,
    required this.rawUtterance,
    required this.extractorUsed,
  });

  final String intent;
  final String language;
  final String? customer;
  final String? supplier;
  final String? item;
  final double? quantity;
  final String? unit;
  final int? unitPricePaise;
  final int? totalAmountPaise;
  final String paymentMethod;
  final String? notes;
  final String? targetTransactionId;
  final String? aliasPhrase;
  final String? targetType;
  final String? canonicalValue;
  final ConfidenceBreakdown confidence;
  final List<String> missingFields;
  final bool requiresConfirmation;
  final bool isQuery;
  final String rawUtterance;
  final String extractorUsed;

  ExtractedCommand copyWith({
    String? intent,
    String? customer,
    String? item,
    double? quantity,
    String? unit,
    int? totalAmountPaise,
    String? notes,
  }) {
    final nextAmount = totalAmountPaise ?? this.totalAmountPaise;
    final nextMissing = <String>[
      if (nextAmount == null || nextAmount <= 0) 'amount',
      if ((intent ?? this.intent) == 'credit_sale' || (intent ?? this.intent) == 'repayment')
        if ((customer ?? this.customer)?.trim().isEmpty ?? true) 'customer',
    ];
    return ExtractedCommand(
      intent: intent ?? this.intent,
      language: language,
      customer: customer ?? this.customer,
      supplier: supplier,
      item: item ?? this.item,
      quantity: quantity ?? this.quantity,
      unit: unit ?? this.unit,
      unitPricePaise: unitPricePaise,
      totalAmountPaise: nextAmount,
      paymentMethod: paymentMethod,
      notes: notes ?? this.notes,
      targetTransactionId: targetTransactionId,
      aliasPhrase: aliasPhrase,
      targetType: targetType,
      canonicalValue: canonicalValue,
      confidence: confidence,
      missingFields: nextMissing,
      requiresConfirmation: requiresConfirmation,
      isQuery: isQuery,
      rawUtterance: rawUtterance,
      extractorUsed: extractorUsed,
    );
  }

  factory ExtractedCommand.fromJson(Map<String, dynamic> json) {
    return ExtractedCommand(
      intent: (json['intent'] ?? 'sale').toString(),
      language: (json['language'] ?? 'en-IN').toString(),
      customer: json['customer']?.toString(),
      supplier: json['supplier']?.toString(),
      item: json['item']?.toString(),
      quantity: _asNullableDouble(json['quantity']),
      unit: json['unit']?.toString(),
      unitPricePaise: _asNullableInt(json['unit_price_paise']),
      totalAmountPaise: _asNullableInt(json['total_amount_paise']),
      paymentMethod: (json['payment_method'] ?? 'cash').toString(),
      notes: json['notes']?.toString(),
      targetTransactionId: json['target_transaction_id']?.toString(),
      aliasPhrase: json['alias_phrase']?.toString(),
      targetType: json['target_type']?.toString(),
      canonicalValue: json['canonical_value']?.toString(),
      confidence: json['confidence'] is Map<String, dynamic>
          ? ConfidenceBreakdown.fromJson(json['confidence'] as Map<String, dynamic>)
          : const ConfidenceBreakdown(
              speechRecognition: null,
              intent: 0.85,
              entityExtraction: 0.85,
              source: 'server',
            ),
      missingFields: (json['missing_fields'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      requiresConfirmation: json['requires_confirmation'] as bool? ?? true,
      isQuery: json['is_query'] as bool? ?? false,
      rawUtterance: (json['raw_utterance'] ?? '').toString(),
      extractorUsed: (json['extractor_used'] ?? 'hybrid').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'intent': intent,
        'language': language,
        'customer': customer,
        'supplier': supplier,
        'item': item,
        'quantity': quantity,
        'unit': unit,
        'unit_price_paise': unitPricePaise,
        'total_amount_paise': totalAmountPaise,
        'payment_method': paymentMethod,
        'notes': notes,
        'target_transaction_id': targetTransactionId,
        'alias_phrase': aliasPhrase,
        'target_type': targetType,
        'canonical_value': canonicalValue,
        'confidence': confidence.toJson(),
        'missing_fields': missingFields,
        'requires_confirmation': requiresConfirmation,
        'is_query': isQuery,
        'raw_utterance': rawUtterance,
        'extractor_used': extractorUsed,
      };
}

class VoicePipelineResponse {
  const VoicePipelineResponse({
    required this.operationId,
    required this.commandHash,
    required this.status,
    required this.transcript,
    required this.extracted,
    required this.confirmationPromptText,
    required this.speechResponseText,
    required this.clarificationNeeded,
    required this.clarificationQuestions,
    this.queryResult,
    this.committedTransaction,
    this.extra,
  });

  final String operationId;
  final String commandHash;
  final String status;
  final String transcript;
  final ExtractedCommand extracted;
  final String confirmationPromptText;
  final String speechResponseText;
  final bool clarificationNeeded;
  final List<String> clarificationQuestions;
  final Map<String, dynamic>? queryResult;
  final Transaction? committedTransaction;
  final Map<String, dynamic>? extra;

  factory VoicePipelineResponse.fromJson(Map<String, dynamic> json) {
    return VoicePipelineResponse(
      operationId: (json['operation_id'] ?? '').toString(),
      commandHash: (json['command_hash'] ?? '').toString(),
      status: (json['status'] ?? json['state'] ?? 'awaiting_confirmation').toString(),
      transcript: (json['transcript'] ?? '').toString(),
      extracted: ExtractedCommand.fromJson(
        (json['extracted'] as Map<String, dynamic>?) ??
            (json['command'] as Map<String, dynamic>?) ??
            const {},
      ),
      confirmationPromptText:
          (json['confirmation_prompt_text'] ?? json['readback_text'] ?? '').toString(),
      speechResponseText:
          (json['speech_response_text'] ?? json['response_text'] ?? '').toString(),
      clarificationNeeded: json['clarification_needed'] as bool? ??
          (json['state'] == 'clarifying'),
      clarificationQuestions: (json['clarification_questions'] as List<dynamic>? ??
              [if (json['clarification_question'] != null) json['clarification_question']])
          .map((e) => e.toString())
          .toList(),
      queryResult: json['query_result'] as Map<String, dynamic>?,
      committedTransaction: json['committed_transaction'] is Map<String, dynamic>
          ? Transaction.fromJson(json['committed_transaction'] as Map<String, dynamic>)
          : (json['transaction'] is Map<String, dynamic>
              ? Transaction.fromJson(json['transaction'] as Map<String, dynamic>)
              : null),
      extra: json['extra'] as Map<String, dynamic>?,
    );
  }
}

class TransactionItem {
  const TransactionItem({
    required this.id,
    this.itemId,
    required this.itemName,
    required this.quantity,
    required this.unit,
    required this.unitPricePaise,
    required this.lineTotalPaise,
  });

  final String id;
  final String? itemId;
  final String itemName;
  final String quantity;
  final String unit;
  final int unitPricePaise;
  final int lineTotalPaise;

  factory TransactionItem.fromJson(Map<String, dynamic> json) {
    return TransactionItem(
      id: (json['id'] ?? '').toString(),
      itemId: json['item_id']?.toString(),
      itemName: (json['item_name'] ?? '').toString(),
      quantity: (json['quantity'] ?? '1').toString(),
      unit: (json['unit'] ?? 'pcs').toString(),
      unitPricePaise: _asInt(json['unit_price_paise']),
      lineTotalPaise: _asInt(json['line_total_paise']),
    );
  }
}

class TransactionRevision {
  const TransactionRevision({
    required this.id,
    required this.reason,
    this.previousAmountPaise,
    required this.newAmountPaise,
    required this.revisedAt,
  });

  final String id;
  final String reason;
  final int? previousAmountPaise;
  final int newAmountPaise;
  final String revisedAt;

  factory TransactionRevision.fromJson(Map<String, dynamic> json) {
    return TransactionRevision(
      id: (json['id'] ?? '').toString(),
      reason: (json['reason'] ?? '').toString(),
      previousAmountPaise: _asNullableInt(json['previous_amount_paise']),
      newAmountPaise: _asInt(json['new_amount_paise']),
      revisedAt: (json['revised_at'] ?? '').toString(),
    );
  }
}

class Transaction {
  const Transaction({
    required this.id,
    required this.operationId,
    required this.shopId,
    this.customerId,
    this.customerName,
    required this.type,
    required this.totalAmountPaise,
    required this.paymentMethod,
    required this.status,
    required this.rawUtterance,
    required this.language,
    required this.sourceMode,
    this.notes,
    required this.isSimulated,
    required this.createdAt,
    this.committedAt,
    required this.deviceId,
    required this.items,
    required this.revisions,
  });

  final String id;
  final String operationId;
  final String shopId;
  final String? customerId;
  final String? customerName;
  final String type;
  final int totalAmountPaise;
  final String paymentMethod;
  final String status;
  final String rawUtterance;
  final String language;
  final String sourceMode;
  final String? notes;
  final bool isSimulated;
  final String createdAt;
  final String? committedAt;
  final String deviceId;
  final List<TransactionItem> items;
  final List<TransactionRevision> revisions;

  factory Transaction.fromJson(Map<String, dynamic> json) {
    return Transaction(
      id: (json['id'] ?? '').toString(),
      operationId: (json['operation_id'] ?? '').toString(),
      shopId: (json['shop_id'] ?? '').toString(),
      customerId: json['customer_id']?.toString(),
      customerName: json['customer_name']?.toString(),
      type: (json['type'] ?? 'sale').toString(),
      totalAmountPaise: _asInt(json['total_amount_paise']),
      paymentMethod: (json['payment_method'] ?? 'cash').toString(),
      status: (json['status'] ?? 'committed').toString(),
      rawUtterance: (json['raw_utterance'] ?? '').toString(),
      language: (json['language'] ?? 'en-IN').toString(),
      sourceMode: (json['source_mode'] ?? 'voice').toString(),
      notes: json['notes']?.toString(),
      isSimulated: json['is_simulated'] as bool? ?? false,
      createdAt: (json['created_at'] ?? '').toString(),
      committedAt: json['committed_at']?.toString(),
      deviceId: (json['device_id'] ?? '').toString(),
      items: (json['items'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(TransactionItem.fromJson)
          .toList(),
      revisions: (json['revisions'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(TransactionRevision.fromJson)
          .toList(),
    );
  }
}

class CustomerBalance {
  const CustomerBalance({
    required this.id,
    required this.shopId,
    required this.name,
    this.phone,
    this.notes,
    required this.isSimulated,
    required this.totalCreditPaise,
    required this.totalRepaidPaise,
    required this.outstandingPaise,
    this.oldestUnpaidAt,
    required this.createdAt,
  });

  final String id;
  final String shopId;
  final String name;
  final String? phone;
  final String? notes;
  final bool isSimulated;
  final int totalCreditPaise;
  final int totalRepaidPaise;
  final int outstandingPaise;
  final String? oldestUnpaidAt;
  final String createdAt;

  factory CustomerBalance.fromJson(Map<String, dynamic> json) {
    return CustomerBalance(
      id: (json['id'] ?? '').toString(),
      shopId: (json['shop_id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      phone: json['phone']?.toString(),
      notes: json['notes']?.toString(),
      isSimulated: json['is_simulated'] as bool? ?? false,
      totalCreditPaise: _asInt(json['total_credit_paise']),
      totalRepaidPaise: _asInt(json['total_repaid_paise']),
      outstandingPaise: _asInt(json['outstanding_paise']),
      oldestUnpaidAt: json['oldest_unpaid_at']?.toString(),
      createdAt: (json['created_at'] ?? '').toString(),
    );
  }
}

class Item {
  const Item({
    required this.id,
    required this.shopId,
    required this.name,
    required this.category,
    required this.unit,
    required this.stockQuantity,
    required this.reorderLevel,
    required this.defaultPricePaise,
    required this.isLowStock,
    required this.isSimulated,
  });

  final String id;
  final String shopId;
  final String name;
  final String category;
  final String unit;
  final String stockQuantity;
  final String reorderLevel;
  final int defaultPricePaise;
  final bool isLowStock;
  final bool isSimulated;

  factory Item.fromJson(Map<String, dynamic> json) {
    return Item(
      id: (json['id'] ?? '').toString(),
      shopId: (json['shop_id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      unit: (json['unit'] ?? 'pcs').toString(),
      stockQuantity: (json['stock_quantity'] ?? '0').toString(),
      reorderLevel: (json['reorder_level'] ?? '0').toString(),
      defaultPricePaise: _asInt(json['default_price_paise']),
      isLowStock: json['is_low_stock'] as bool? ?? false,
      isSimulated: json['is_simulated'] as bool? ?? false,
    );
  }
}

class Reminder {
  const Reminder({
    required this.id,
    required this.shopId,
    required this.customerId,
    required this.customerName,
    required this.outstandingPaise,
    required this.draftText,
    required this.language,
    required this.status,
    required this.isSimulated,
    required this.createdAt,
    this.approvedAt,
    required this.autoSendEnabled,
    required this.deliveryNotice,
  });

  final String id;
  final String shopId;
  final String customerId;
  final String customerName;
  final int outstandingPaise;
  final String draftText;
  final String language;
  final String status;
  final bool isSimulated;
  final String createdAt;
  final String? approvedAt;
  final bool autoSendEnabled;
  final String deliveryNotice;

  factory Reminder.fromJson(Map<String, dynamic> json) {
    return Reminder(
      id: (json['id'] ?? '').toString(),
      shopId: (json['shop_id'] ?? '').toString(),
      customerId: (json['customer_id'] ?? '').toString(),
      customerName: (json['customer_name'] ?? '').toString(),
      outstandingPaise: _asInt(json['outstanding_paise']),
      draftText: (json['draft_text'] ?? '').toString(),
      language: (json['language'] ?? 'en-IN').toString(),
      status: (json['status'] ?? 'draft').toString(),
      isSimulated: json['is_simulated'] as bool? ?? false,
      createdAt: (json['created_at'] ?? '').toString(),
      approvedAt: json['approved_at']?.toString(),
      autoSendEnabled: json['auto_send_enabled'] as bool? ?? false,
      deliveryNotice: (json['delivery_notice'] ?? '').toString(),
    );
  }
}

class BestSellingItem {
  const BestSellingItem({
    required this.itemName,
    required this.unit,
    required this.quantity,
    required this.revenuePaise,
  });

  final String itemName;
  final String unit;
  final String quantity;
  final int revenuePaise;

  factory BestSellingItem.fromJson(Map<String, dynamic> json) {
    return BestSellingItem(
      itemName: (json['item_name'] ?? '').toString(),
      unit: (json['unit'] ?? '').toString(),
      quantity: (json['quantity'] ?? '0').toString(),
      revenuePaise: _asInt(json['revenue_paise']),
    );
  }
}

class DailySummary {
  const DailySummary({
    required this.shopId,
    required this.date,
    required this.totalSalesPaise,
    required this.cashSalesPaise,
    required this.creditGivenPaise,
    required this.totalPurchasesPaise,
    required this.totalExpensesPaise,
    required this.cashCollectedPaise,
    required this.outstandingCreditPaise,
    required this.bestSellingItems,
    required this.lowStockItems,
    required this.simulatedCount,
    required this.realCount,
  });

  final String shopId;
  final String date;
  final int totalSalesPaise;
  final int cashSalesPaise;
  final int creditGivenPaise;
  final int totalPurchasesPaise;
  final int totalExpensesPaise;
  final int cashCollectedPaise;
  final int outstandingCreditPaise;
  final List<BestSellingItem> bestSellingItems;
  final List<Item> lowStockItems;
  final int simulatedCount;
  final int realCount;

  factory DailySummary.fromJson(Map<String, dynamic> json) {
    return DailySummary(
      shopId: (json['shop_id'] ?? '').toString(),
      date: (json['date'] ?? '').toString(),
      totalSalesPaise: _asInt(json['total_sales_paise']),
      cashSalesPaise: _asInt(json['cash_sales_paise']),
      creditGivenPaise: _asInt(json['credit_given_paise']),
      totalPurchasesPaise: _asInt(json['total_purchases_paise']),
      totalExpensesPaise: _asInt(json['total_expenses_paise']),
      cashCollectedPaise: _asInt(json['cash_collected_paise']),
      outstandingCreditPaise: _asInt(json['outstanding_credit_paise']),
      bestSellingItems: (json['best_selling_items'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(BestSellingItem.fromJson)
          .toList(),
      lowStockItems: (json['low_stock_items'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(Item.fromJson)
          .toList(),
      simulatedCount: _asInt(json['simulated_count']),
      realCount: _asInt(json['real_count']),
    );
  }
}

class DialectAlias {
  const DialectAlias({
    required this.id,
    required this.shopId,
    required this.aliasPhrase,
    required this.targetType,
    required this.canonicalValue,
    required this.usageCount,
    required this.source,
    this.updatedAt,
  });

  final String id;
  final String shopId;
  final String aliasPhrase;
  final String targetType;
  final String canonicalValue;
  final int usageCount;
  final String source;
  final String? updatedAt;

  factory DialectAlias.fromJson(Map<String, dynamic> json) {
    return DialectAlias(
      id: (json['id'] ?? '').toString(),
      shopId: (json['shop_id'] ?? '').toString(),
      aliasPhrase: (json['alias_phrase'] ?? '').toString(),
      targetType: (json['target_type'] ?? 'item').toString(),
      canonicalValue: (json['canonical_value'] ?? '').toString(),
      usageCount: _asInt(json['usage_count']),
      source: (json['source'] ?? 'manual').toString(),
      updatedAt: json['updated_at']?.toString(),
    );
  }
}

class AiStatus {
  const AiStatus({
    required this.llmProvider,
    required this.llmConfigured,
    required this.elevenlabsConfigured,
    required this.cloudSttConfigured,
    required this.activeExtractor,
    required this.notice,
    required this.deterministicFinancialGuard,
  });

  final String llmProvider;
  final bool llmConfigured;
  final bool elevenlabsConfigured;
  final bool cloudSttConfigured;
  final String activeExtractor;
  final String notice;
  final bool deterministicFinancialGuard;

  factory AiStatus.fromJson(Map<String, dynamic> json) {
    return AiStatus(
      llmProvider: (json['llm_provider'] ?? 'hybrid').toString(),
      llmConfigured: json['llm_configured'] as bool? ?? false,
      elevenlabsConfigured: json['elevenlabs_configured'] as bool? ?? false,
      cloudSttConfigured: json['cloud_stt_configured'] as bool? ?? false,
      activeExtractor: (json['active_extractor'] ?? '').toString(),
      notice: (json['notice'] ?? '').toString(),
      deterministicFinancialGuard: json['deterministic_financial_guard'] as bool? ?? true,
    );
  }
}

class VoiceCapabilities {
  const VoiceCapabilities({
    required this.serverOfflineSttAvailable,
    required this.cloudSttAvailable,
    required this.elevenlabsTtsAvailable,
    required this.elevenlabsTeluguTtsAvailable,
    required this.offlineDisclosure,
    required this.activeVoiceLanguages,
  });

  final bool serverOfflineSttAvailable;
  final bool cloudSttAvailable;
  final bool elevenlabsTtsAvailable;
  final bool elevenlabsTeluguTtsAvailable;
  final String offlineDisclosure;
  final List<String> activeVoiceLanguages;

  factory VoiceCapabilities.fromJson(Map<String, dynamic> json) {
    return VoiceCapabilities(
      serverOfflineSttAvailable: json['server_offline_stt_available'] as bool? ?? false,
      cloudSttAvailable: json['cloud_stt_available'] as bool? ?? false,
      elevenlabsTtsAvailable: json['elevenlabs_tts_available'] as bool? ?? false,
      elevenlabsTeluguTtsAvailable: json['elevenlabs_telugu_tts_available'] as bool? ?? false,
      offlineDisclosure: (json['offline_disclosure'] ?? '').toString(),
      activeVoiceLanguages: (json['active_voice_languages'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
    );
  }
}

class PaymentAccount {
  const PaymentAccount({
    required this.provider,
    required this.bankName,
    required this.accountMasked,
    required this.upiId,
    required this.soundboxEnabled,
    required this.soundboxLanguage,
  });

  final String provider;
  final String bankName;
  final String accountMasked;
  final String upiId;
  final bool soundboxEnabled;
  final String soundboxLanguage;

  factory PaymentAccount.fromJson(Map<String, dynamic> json) {
    return PaymentAccount(
      provider: (json['provider'] ?? 'All UPI Apps').toString(),
      bankName: (json['bank_name'] ?? '').toString(),
      accountMasked: (json['account_masked'] ?? '').toString(),
      upiId: (json['upi_id'] ?? 'srilakshmi.kirana@ybl').toString(),
      soundboxEnabled: json['soundbox_enabled'] as bool? ?? true,
      soundboxLanguage: (json['soundbox_language'] ?? 'en-IN').toString(),
    );
  }
}

class PaymentEvent {
  const PaymentEvent({
    required this.id,
    required this.provider,
    required this.payerName,
    this.payerVpa,
    required this.amountPaise,
    required this.status,
    required this.createdAt,
    this.isSimulated = false,
    this.spokenAnnouncement,
  });

  final String id;
  final String provider;
  final String payerName;
  final String? payerVpa;
  final int amountPaise;
  final String status;
  final String createdAt;
  final bool isSimulated;
  final String? spokenAnnouncement;

  factory PaymentEvent.fromJson(Map<String, dynamic> json) {
    return PaymentEvent(
      id: (json['id'] ?? '').toString(),
      provider: (json['provider'] ?? 'PhonePe').toString(),
      payerName: (json['payer_name'] ?? 'Customer').toString(),
      payerVpa: json['payer_vpa']?.toString(),
      amountPaise: _asInt(json['amount_paise']),
      status: (json['status'] ?? 'pending_review').toString(),
      createdAt: (json['created_at'] ?? '').toString(),
      isSimulated: json['is_simulated'] as bool? ?? false,
      spokenAnnouncement: json['spoken_announcement']?.toString(),
    );
  }
}

class PaymentsOverview {
  const PaymentsOverview({
    required this.account,
    required this.events,
  });

  final PaymentAccount account;
  final List<PaymentEvent> events;

  factory PaymentsOverview.fromJson(Map<String, dynamic> json) {
    return PaymentsOverview(
      account: PaymentAccount.fromJson(
        (json['account'] as Map<String, dynamic>?) ?? const {},
      ),
      events: (json['events'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(PaymentEvent.fromJson)
          .toList(),
    );
  }
}

class GroupBuyingQuote {
  const GroupBuyingQuote({
    required this.id,
    required this.wholesalerName,
    required this.itemName,
    required this.unit,
    required this.quantitySlab,
    required this.individualPricePaise,
    required this.groupPricePaise,
    required this.savingsPerUnitPaise,
  });

  final String id;
  final String wholesalerName;
  final String itemName;
  final String unit;
  final int quantitySlab;
  final int individualPricePaise;
  final int groupPricePaise;
  final int savingsPerUnitPaise;

  factory GroupBuyingQuote.fromJson(Map<String, dynamic> json) {
    return GroupBuyingQuote(
      id: (json['id'] ?? '').toString(),
      wholesalerName: (json['wholesaler_name'] ?? '').toString(),
      itemName: (json['item_name'] ?? '').toString(),
      unit: (json['unit'] ?? '').toString(),
      quantitySlab: _asInt(json['quantity_slab']),
      individualPricePaise: _asInt(json['individual_price_paise']),
      groupPricePaise: _asInt(json['group_price_paise']),
      savingsPerUnitPaise: _asInt(json['savings_per_unit_paise']),
    );
  }
}

class GroupOpportunity {
  const GroupOpportunity({
    required this.id,
    required this.itemName,
    required this.unit,
    required this.yourCurrentStock,
    required this.yourRequestedQuantity,
    required this.pooledQuantity,
    required this.individualUnitPricePaise,
    required this.groupUnitPricePaise,
    required this.estimatedSavingsPaise,
    required this.wholesalerName,
    required this.allShopsApproved,
    required this.status,
    required this.disclaimer,
  });

  final String id;
  final String itemName;
  final String unit;
  final String yourCurrentStock;
  final String yourRequestedQuantity;
  final String pooledQuantity;
  final int individualUnitPricePaise;
  final int groupUnitPricePaise;
  final int estimatedSavingsPaise;
  final String wholesalerName;
  final bool allShopsApproved;
  final String status;
  final String disclaimer;

  factory GroupOpportunity.fromJson(Map<String, dynamic> json) {
    return GroupOpportunity(
      id: (json['id'] ?? '').toString(),
      itemName: (json['item_name'] ?? '').toString(),
      unit: (json['unit'] ?? '').toString(),
      yourCurrentStock: (json['your_current_stock'] ?? '0').toString(),
      yourRequestedQuantity: (json['your_requested_quantity'] ?? '0').toString(),
      pooledQuantity: (json['pooled_quantity'] ?? '0').toString(),
      individualUnitPricePaise: _asInt(json['individual_unit_price_paise']),
      groupUnitPricePaise: _asInt(json['group_unit_price_paise']),
      estimatedSavingsPaise: _asInt(json['estimated_savings_paise']),
      wholesalerName: (json['wholesaler_name'] ?? '').toString(),
      allShopsApproved: json['all_shops_approved'] as bool? ?? false,
      status: (json['status'] ?? 'open').toString(),
      disclaimer: (json['disclaimer'] ?? '').toString(),
    );
  }
}

class GroupBuyingOverview {
  const GroupBuyingOverview({
    required this.shopId,
    required this.simulatedShopsCount,
    required this.simulatedWholesalersCount,
    required this.disclaimer,
    required this.quotes,
    required this.opportunities,
  });

  final String shopId;
  final int simulatedShopsCount;
  final int simulatedWholesalersCount;
  final String disclaimer;
  final List<GroupBuyingQuote> quotes;
  final List<GroupOpportunity> opportunities;

  factory GroupBuyingOverview.fromJson(Map<String, dynamic> json) {
    return GroupBuyingOverview(
      shopId: (json['shop_id'] ?? '').toString(),
      simulatedShopsCount: _asInt(json['simulated_shops_count']),
      simulatedWholesalersCount: _asInt(json['simulated_wholesalers_count']),
      disclaimer: (json['disclaimer'] ?? '').toString(),
      quotes: (json['wholesaler_quotes'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(GroupBuyingQuote.fromJson)
          .toList(),
      opportunities: (json['opportunities'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(GroupOpportunity.fromJson)
          .toList(),
    );
  }
}

class OfflineCatalogItem {
  const OfflineCatalogItem({
    required this.id,
    required this.name,
    required this.unit,
    required this.defaultPricePaise,
  });

  final String id;
  final String name;
  final String unit;
  final int defaultPricePaise;

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'unit': unit,
        'default_price_paise': defaultPricePaise,
      };

  factory OfflineCatalogItem.fromJson(Map<String, dynamic> json) {
    return OfflineCatalogItem(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      unit: (json['unit'] ?? 'pcs').toString(),
      defaultPricePaise: _asInt(json['default_price_paise']),
    );
  }
}

class OfflineCatalogCustomer {
  const OfflineCatalogCustomer({required this.id, required this.name});

  final String id;
  final String name;

  Map<String, dynamic> toJson() => {'id': id, 'name': name};

  factory OfflineCatalogCustomer.fromJson(Map<String, dynamic> json) {
    return OfflineCatalogCustomer(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
    );
  }
}

class OfflineCatalogAlias {
  const OfflineCatalogAlias({
    required this.aliasPhrase,
    required this.targetType,
    required this.canonicalValue,
  });

  final String aliasPhrase;
  final String targetType;
  final String canonicalValue;

  Map<String, dynamic> toJson() => {
        'alias_phrase': aliasPhrase,
        'target_type': targetType,
        'canonical_value': canonicalValue,
      };

  factory OfflineCatalogAlias.fromJson(Map<String, dynamic> json) {
    return OfflineCatalogAlias(
      aliasPhrase: (json['alias_phrase'] ?? '').toString(),
      targetType: (json['target_type'] ?? 'item').toString(),
      canonicalValue: (json['canonical_value'] ?? '').toString(),
    );
  }
}

class OfflineCatalogSnapshot {
  const OfflineCatalogSnapshot({
    required this.shopId,
    required this.items,
    required this.customers,
    required this.aliases,
    required this.updatedAt,
  });

  final String shopId;
  final List<OfflineCatalogItem> items;
  final List<OfflineCatalogCustomer> customers;
  final List<OfflineCatalogAlias> aliases;
  final String updatedAt;
}

class OfflineQueuedOperation {
  const OfflineQueuedOperation({
    required this.operationId,
    required this.shopId,
    required this.deviceId,
    required this.clientEventTime,
    required this.type,
    this.customerName,
    required this.totalAmountPaise,
    required this.paymentMethod,
    required this.rawUtterance,
    required this.language,
    required this.sourceMode,
    this.notes,
    required this.items,
    this.syncStatus = 'pending',
    this.errorMessage,
  });

  final String operationId;
  final String shopId;
  final String deviceId;
  final String clientEventTime;
  final String type;
  final String? customerName;
  final int totalAmountPaise;
  final String paymentMethod;
  final String rawUtterance;
  final String language;
  final String sourceMode;
  final String? notes;
  final List<Map<String, dynamic>> items;
  final String syncStatus;
  final String? errorMessage;

  Map<String, dynamic> toSyncPayload() => {
        'operation_id': operationId,
        'shop_id': shopId,
        'device_id': deviceId,
        'client_event_time': clientEventTime,
        'type': type,
        'customer_name': customerName,
        'total_amount_paise': totalAmountPaise,
        'payment_method': paymentMethod,
        'raw_utterance': rawUtterance,
        'language': language,
        'source_mode': sourceMode,
        'notes': notes,
        'items': items,
      };
}
