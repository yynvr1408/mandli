import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/intention_controller.dart';
import '../shared/mandli_widgets.dart';

class StockScreen extends ConsumerStatefulWidget {
  const StockScreen({super.key});

  @override
  ConsumerState<StockScreen> createState() => _StockScreenState();
}

class _StockScreenState extends ConsumerState<StockScreen> {
  List<Item> _items = const [];
  bool _lowOnly = false;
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
      final list = await ref.read(apiClientProvider).getItems();
      if (!mounted) return;
      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      setState(() {
        _items = list;
        _loading = false;
      });
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.stock(
              repo: repo,
              uiLocale: session.uiLocale,
              items: list,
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

  Future<void> _adjustStockDialog(Item item) async {
    final deltaCtrl = TextEditingController(text: '5');
    final reasonCtrl = TextEditingController(text: 'Restock count update');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Adjust · ${item.name}'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: deltaCtrl,
              keyboardType: const TextInputType.numberWithOptions(signed: true, decimal: true),
              decoration: InputDecoration(labelText: 'Change (+/- ${item.unit})'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: reasonCtrl,
              decoration: const InputDecoration(labelText: 'Reason'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Apply')),
        ],
      ),
    );
    if (ok == true && deltaCtrl.text.trim().isNotEmpty) {
      await ref
          .read(apiClientProvider)
          .adjustStock(item.id, deltaCtrl.text.trim(), reasonCtrl.text.trim());
      ref.read(appSessionProvider.notifier).bumpRefresh();
      await _load();
    }
    deltaCtrl.dispose();
    reasonCtrl.dispose();
  }

  Future<void> _addItemDialog() async {
    final nameCtrl = TextEditingController();
    final catCtrl = TextEditingController(text: 'Grains & Staples');
    final unitCtrl = TextEditingController(text: 'kg');
    final qtyCtrl = TextEditingController(text: '10');
    final priceCtrl = TextEditingController(text: '50');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Stock Item'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Item Name')),
              const SizedBox(height: 8),
              TextField(controller: catCtrl, decoration: const InputDecoration(labelText: 'Category')),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(child: TextField(controller: qtyCtrl, decoration: const InputDecoration(labelText: 'Qty'))),
                  const SizedBox(width: 8),
                  Expanded(child: TextField(controller: unitCtrl, decoration: const InputDecoration(labelText: 'Unit'))),
                ],
              ),
              const SizedBox(height: 8),
              TextField(
                controller: priceCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Price (₹ per unit)'),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Add Item')),
        ],
      ),
    );
    if (ok == true && nameCtrl.text.trim().isNotEmpty) {
      final price = double.tryParse(priceCtrl.text.trim()) ?? 0;
      await ref.read(apiClientProvider).createItem(
            name: nameCtrl.text.trim(),
            category: catCtrl.text.trim(),
            unit: unitCtrl.text.trim().isEmpty ? 'pcs' : unitCtrl.text.trim(),
            stockQuantity: qtyCtrl.text.trim().isEmpty ? '0' : qtyCtrl.text.trim(),
            reorderLevel: '5',
            defaultPricePaise: (price * 100).round(),
          );
      ref.read(appSessionProvider.notifier).bumpRefresh();
      await _load();
    }
    nameCtrl.dispose();
    catCtrl.dispose();
    unitCtrl.dispose();
    qtyCtrl.dispose();
    priceCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);

    final shown = _lowOnly ? _items.where((i) => i.isLowStock).toList() : _items;

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(pack.tr('stockTitle'), style: Theme.of(context).textTheme.headlineSmall),
                    Text(pack.tr('stockSubtitle'), style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
              ),
              ElevatedButton.icon(
                onPressed: _addItemDialog,
                icon: const Icon(Icons.add, size: 18),
                label: Text(pack.tr('addItem')),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              FilterChip(
                selected: !_lowOnly,
                label: Text('${pack.tr('totalItems')}: ${_items.length}'),
                onSelected: (_) => setState(() => _lowOnly = false),
              ),
              FilterChip(
                selected: _lowOnly,
                label: Text('${pack.tr('lowStockItems')}: ${_items.where((i) => i.isLowStock).length}'),
                selectedColor: MandliColors.creditTint,
                onSelected: (_) => setState(() => _lowOnly = true),
              ),
            ],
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
          if (_loading && _items.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (shown.isEmpty && _error == null)
            EmptyStateCard(
              icon: Icons.inventory_2_outlined,
              title: pack.tr('stockTitle'),
              subtitle: pack.tr('noMatchingEntries'),
            )
          else
            ...shown.map((item) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    title: Text(
                      repo.translateItem(item.name, session.uiLocale),
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      '${repo.translateCategory(item.category, session.uiLocale)} · ${MandliFormatters.formatInr(item.defaultPricePaise)}/${item.unit}',
                    ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        StatusChipBadge(
                          label: '${item.stockQuantity} ${item.unit}',
                          background: item.isLowStock
                              ? MandliColors.creditTint
                              : MandliColors.emeraldTint,
                          foreground: item.isLowStock
                              ? MandliColors.creditTerracotta
                              : MandliColors.positiveEmerald,
                        ),
                        IconButton(
                          icon: const Icon(Icons.tune, size: 20),
                          onPressed: () => _adjustStockDialog(item),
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
