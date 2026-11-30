import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/intention_controller.dart';
import '../shared/mandli_widgets.dart';

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({super.key});

  @override
  ConsumerState<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends ConsumerState<ReportsScreen> {
  DailySummary? _summary;
  Map<String, dynamic>? _reconcile;
  bool _consent = true;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    if (!mounted) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final api = ref.read(apiClientProvider);
      final results = await Future.wait([
        api.getDailySummary(),
        api.reconcileLedger(),
      ]);
      if (!mounted) return;
      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      final summary = results[0] as DailySummary;
      final reconcile = results[1] as Map<String, dynamic>;
      final isReconciled = (reconcile['is_reconciled'] ?? reconcile['all_match']) == true;
      setState(() {
        _summary = summary;
        _reconcile = reconcile;
        _loading = false;
      });
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.reports(
              repo: repo,
              uiLocale: session.uiLocale,
              summary: summary,
              isReconciled: isReconciled,
            ),
          );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
      });
    }
  }

  Future<void> _exportReport() async {
    if (!_consent) return;
    final res = await ref.read(apiClientProvider).exportSummary(true);
    await SharePlus.instance.share(
      ShareParams(text: const JsonEncoder.withIndent('  ').convert(res)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final pack = ref.watch(languageRepoProvider).packFor(session.uiLocale);
    final matched = _reconcile == null
        ? true
        : ((_reconcile?['is_reconciled'] ?? _reconcile?['all_match']) == true);

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(pack.tr('reportsTitle'), style: Theme.of(context).textTheme.headlineSmall),
          Text(pack.tr('reportsSubtitle'), style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 12),
          if (_error != null)
            LoadErrorBanner(
              message: _error!,
              onRetry: _load,
              retryLabel: pack.tr('retryAction'),
              onOpenSettings: () => context.go('/settings'),
              settingsLabel: pack.tr('navSettings'),
            ),
          if (_loading && _summary == null)
            const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
          else if (_summary != null) ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(pack.tr('dailyFinancialSummary'),
                        style: Theme.of(context).textTheme.titleMedium),
                    const Divider(height: 16),
                    _row(pack.tr('todaySales'), MandliFormatters.formatInr(_summary!.totalSalesPaise)),
                    _row(pack.tr('cashCollected'),
                        MandliFormatters.formatInr(_summary!.cashCollectedPaise)),
                    _row(pack.tr('pendingUdhaar'),
                        MandliFormatters.formatInr(_summary!.outstandingCreditPaise)),
                    _row(pack.tr('kpiPurchasesToday'),
                        MandliFormatters.formatInr(_summary!.totalPurchasesPaise)),
                    _row(pack.tr('todayExpenses'),
                        MandliFormatters.formatInr(_summary!.totalExpensesPaise)),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            Card(
              color: matched ? MandliColors.emeraldTint : MandliColors.creditTint,
              child: ListTile(
                leading: Icon(
                  matched ? Icons.verified_outlined : Icons.warning_amber,
                  color: matched ? MandliColors.positiveEmerald : MandliColors.creditTerracotta,
                ),
                title: Text(pack.tr('balanceCheckTitle')),
                subtitle: Text(
                  matched ? pack.tr('balanceAllMatch') : pack.tr('balanceDiscrepancy'),
                ),
              ),
            ),
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      value: _consent,
                      title: Text(pack.tr('exportConsent'), style: const TextStyle(fontSize: 13)),
                      onChanged: (v) => setState(() => _consent = v ?? false),
                    ),
                    ElevatedButton.icon(
                      onPressed: _consent ? _exportReport : null,
                      icon: const Icon(Icons.ios_share, size: 18),
                      label: Text(pack.tr('downloadFile')),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _row(String k, String v) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(k),
          Text(v, style: MandliTheme.tabularNumber(fontSize: 15)),
        ],
      ),
    );
  }
}
