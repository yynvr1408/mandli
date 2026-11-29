import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

import '../models/mandli_models.dart';

/// Persistent offline sync queue & catalog snapshot repository using SQLite (`sqflite`)
/// with an automatic in-memory fallback on web/headless test hosts.
class LocalDatabase {
  LocalDatabase._();
  static final LocalDatabase instance = LocalDatabase._();

  Database? _db;
  final Map<String, OfflineQueuedOperation> _memPending = {};
  final Map<String, OfflineCatalogSnapshot> _memCatalog = {};

  Future<Database?> _getDb() async {
    if (kIsWeb) return null;
    if (_db != null) return _db;
    try {
      final dbPath = await getDatabasesPath();
      _db = await openDatabase(
        p.join(dbPath, 'mandli_offline.db'),
        version: 1,
        onCreate: (db, version) async {
          await db.execute('''
            CREATE TABLE IF NOT EXISTS pending_ops (
              operation_id TEXT PRIMARY KEY,
              shop_id TEXT NOT NULL,
              payload_json TEXT NOT NULL,
              sync_status TEXT NOT NULL,
              error_message TEXT,
              created_at TEXT NOT NULL
            )
          ''');
          await db.execute('''
            CREATE TABLE IF NOT EXISTS offline_catalog (
              shop_id TEXT PRIMARY KEY,
              snapshot_json TEXT NOT NULL,
              updated_at TEXT NOT NULL
            )
          ''');
        },
      );
      return _db;
    } catch (_) {
      return null;
    }
  }

  Future<void> saveCatalog(OfflineCatalogSnapshot snapshot) async {
    _memCatalog[snapshot.shopId] = snapshot;
    final db = await _getDb();
    if (db == null) return;
    final payload = jsonEncode({
      'shop_id': snapshot.shopId,
      'items': snapshot.items.map((e) => e.toJson()).toList(),
      'customers': snapshot.customers.map((e) => e.toJson()).toList(),
      'aliases': snapshot.aliases.map((e) => e.toJson()).toList(),
      'updated_at': snapshot.updatedAt,
    });
    await db.insert(
      'offline_catalog',
      {
        'shop_id': snapshot.shopId,
        'snapshot_json': payload,
        'updated_at': snapshot.updatedAt,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<OfflineCatalogSnapshot?> loadCatalog(String shopId) async {
    final mem = _memCatalog[shopId];
    final db = await _getDb();
    if (db == null) return mem;

    final rows = await db.query(
      'offline_catalog',
      where: 'shop_id = ?',
      whereArgs: [shopId],
      limit: 1,
    );
    if (rows.isEmpty) return mem;

    final decoded = jsonDecode(rows.first['snapshot_json'] as String) as Map<String, dynamic>;
    final snap = OfflineCatalogSnapshot(
      shopId: shopId,
      items: (decoded['items'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OfflineCatalogItem.fromJson)
          .toList(),
      customers: (decoded['customers'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OfflineCatalogCustomer.fromJson)
          .toList(),
      aliases: (decoded['aliases'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OfflineCatalogAlias.fromJson)
          .toList(),
      updatedAt: (decoded['updated_at'] ?? '').toString(),
    );
    _memCatalog[shopId] = snap;
    return snap;
  }

  Future<void> enqueueOperation(OfflineQueuedOperation op) async {
    _memPending[op.operationId] = op;
    final db = await _getDb();
    if (db == null) return;
    await db.insert(
      'pending_ops',
      {
        'operation_id': op.operationId,
        'shop_id': op.shopId,
        'payload_json': jsonEncode(op.toSyncPayload()),
        'sync_status': op.syncStatus,
        'error_message': op.errorMessage,
        'created_at': op.clientEventTime,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<List<OfflineQueuedOperation>> listPendingOperations() async {
    final db = await _getDb();
    if (db == null) return _memPending.values.toList();

    final rows = await db.query('pending_ops', orderBy: 'created_at ASC');
    return rows.map((row) {
      final raw = jsonDecode(row['payload_json'] as String) as Map<String, dynamic>;
      return OfflineQueuedOperation(
        operationId: (raw['operation_id'] ?? '').toString(),
        shopId: (raw['shop_id'] ?? '').toString(),
        deviceId: (raw['device_id'] ?? '').toString(),
        clientEventTime: (raw['client_event_time'] ?? '').toString(),
        type: (raw['type'] ?? 'sale').toString(),
        customerName: raw['customer_name']?.toString(),
        totalAmountPaise: (raw['total_amount_paise'] as num?)?.round() ?? 0,
        paymentMethod: (raw['payment_method'] ?? 'cash').toString(),
        rawUtterance: (raw['raw_utterance'] ?? '').toString(),
        language: (raw['language'] ?? 'en-IN').toString(),
        sourceMode: (raw['source_mode'] ?? 'voice').toString(),
        notes: raw['notes']?.toString(),
        items: (raw['items'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()
            .toList(),
        syncStatus: (row['sync_status'] ?? 'pending').toString(),
        errorMessage: row['error_message']?.toString(),
      );
    }).toList();
  }

  Future<void> removePendingOperation(String operationId) async {
    _memPending.remove(operationId);
    final db = await _getDb();
    if (db == null) return;
    await db.delete(
      'pending_ops',
      where: 'operation_id = ?',
      whereArgs: [operationId],
    );
  }

  /// Exposed for unit verification in headless tests.
  void clearMemoryCache() {
    _memPending.clear();
    _memCatalog.clear();
  }
}
