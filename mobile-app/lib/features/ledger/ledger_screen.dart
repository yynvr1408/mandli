import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:uuid/uuid.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/intention_controller.dart';
import '../shared/mandli_widgets.dart';

class LedgerScreen extends ConsumerStatefulWidget {
  const LedgerScreen({super.key});

  @override
  ConsumerState<LedgerScreen> createState() => _LedgerScreenState();
}

class _LedgerScreenState extends ConsumerState<LedgerScreen> {
  static const Uuid _uuid = Uuid();

  List<Transaction> _txs = const [];
  String _filterType = 'all';
  String _search = '';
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
      final list = await ref.read(apiClientProvider).getTransactions();
      if (!mounted) return;
      setState(() {
        _txs = list;
        _loading = false;
      });
      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.ledger(repo: repo, uiLocale: session.uiLocale, txs: list),
          );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
      });
    }
  }

  Future<void> _showReviseDialog(Transaction tx) async {
    final amountCtrl = TextEditingController(
      text: (tx.totalAmountPaise / 100.0).toStringAsFixed(0),
    );
    final reasonCtrl = TextEditingController(text: 'Corrected bill total');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Revise Transaction'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: amountCtrl,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'New Amount (₹)'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: reasonCtrl,
              decoration: const InputDecoration(labelText: 'Reason'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Save Revision')),
        ],
      ),
    );
    if (ok == true) {
      final rupees = double.tryParse(amountCtrl.text.trim());
      if (rupees != null && rupees > 0) {
        await ref.read(apiClientProvider).reviseTransaction(
              tx.id,
              operationId: _uuid.v4(),
              reason: reasonCtrl.text.trim().isEmpty ? 'Adjusted' : reasonCtrl.text.trim(),
              newTotalAmountPaise: (rupees * 100).round(),
            );
        ref.read(appSessionProvider.notifier).bumpRefresh();
        await _load();
      }
    }
    amountCtrl.dispose();
    reasonCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    ref.listen<int>(
      appSessionProvider.select((s) => s.refreshCounter),
      (prev, next) {
        if (prev != next) _load();
      },
    );

    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);

    final filtered = _txs.where((tx) {
      if (_filterType != 'all' && tx.type != _filterType) return false;
      if (_search.isNotEmpty) {
        final q = _search.toLowerCase();
        return (tx.customerName ?? '').toLowerCase().contains(q) ||
            tx.rawUtterance.toLowerCase().contains(q) ||
            tx.type.toLowerCase().contains(q);
      }
      return true;
    }).toList();

    final filters = [
      ('all', pack.tr('all')),
      ('sale', pack.tr('filterSales')),
      ('credit_sale', pack.tr('filterUdhaar')),
      ('repayment', pack.tr('filterRepaid')),
      ('purchase', pack.tr('filterPurchases')),
      ('expense', pack.tr('filterExpenses')),
    ];

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(pack.tr('ledgerTitle'), style: Theme.of(context).textTheme.headlineSmall),
          Text(pack.tr('ledgerSubtitle'), style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 12),
          TextField(
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: pack.tr('searchPlaceholder'),
            ),
            onChanged: (v) => setState(() => _search = v),
          ),
          const SizedBox(height: 10),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: filters.map((f) {
                final active = f.$1 == _filterType;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    selected: active,
                    label: Text(f.$2, style: const TextStyle(fontSize: 12)),
                    selectedColor: MandliColors.brandPrimary,
                    labelStyle: TextStyle(color: active ? Colors.white : MandliColors.inkPrimary),
                    onSelected: (_) => setState(() => _filterType = f.$1),
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 12),
          if (_error != null)
            LoadErrorBanner(
              message: _error!,
              onRetry: _load,
              retryLabel: pack.tr('retryAction'),
              onOpenSettings: () => context.go('/settings'),
              settingsLabel: pack.tr('navSettings'),
            ),
          if (_loading && _txs.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (filtered.isEmpty && _error == null)
            EmptyStateCard(
              icon: Icons.receipt_long_outlined,
              title: pack.tr('ledgerTitle'),
              subtitle: pack.tr('noMatchingEntries'),
            )
          else
            ...filtered.map((tx) {
              final isCredit = tx.type == 'credit_sale';
              return Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            StatusChipBadge(
                              label: repo.translateIntent(tx.type, session.uiLocale),
                              background:
                                  isCredit ? MandliColors.creditTint : MandliColors.emeraldTint,
                              foreground: isCredit
                                  ? MandliColors.creditTerracotta
                                  : MandliColors.positiveEmerald,
                            ),
                            Text(
                              MandliFormatters.formatInr(tx.totalAmountPaise),
                              style: MandliTheme.tabularNumber(
                                fontSize: 17,
                                color: isCredit
                                    ? MandliColors.creditTerracotta
                                    : MandliColors.positiveEmerald,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        if (tx.customerName != null && tx.customerName!.isNotEmpty)
                          Text(
                            '${pack.tr('customerLabel')}: ${tx.customerName}',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                        if (tx.rawUtterance.isNotEmpty)
                          Text(
                            tx.rawUtterance,
                            style: const TextStyle(fontSize: 13, color: MandliColors.inkSecondary),
                          ),
                        const SizedBox(height: 8),
                        Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 8,
                          runSpacing: 4,
                          children: [
                            Text(
                              MandliFormatters.formatDateTime(tx.createdAt),
                              style: const TextStyle(fontSize: 11, color: MandliColors.inkMuted),
                            ),
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                TextButton(
                                  onPressed: () => _showReviseDialog(tx),
                                  child: Text(pack.tr('reviseEntry'),
                                      style: const TextStyle(fontSize: 12)),
                                ),
                                TextButton.icon(
                                  onPressed: () => CustomerReceiptDialog.show(context, tx),
                                  icon: const Icon(Icons.receipt_outlined, size: 15),
                                  label: Text(pack.tr('openReceipt'),
                                      style: const TextStyle(fontSize: 12)),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }),
        ],
      ),
    );
  }
}
