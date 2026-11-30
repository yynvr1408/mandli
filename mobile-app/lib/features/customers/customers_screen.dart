import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/intention_controller.dart';
import '../shared/mandli_widgets.dart';

class CustomersScreen extends ConsumerStatefulWidget {
  const CustomersScreen({super.key});

  @override
  ConsumerState<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends ConsumerState<CustomersScreen> {
  List<CustomerBalance> _customers = const [];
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
      final list = await ref.read(apiClientProvider).getCustomers();
      if (!mounted) return;
      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      setState(() {
        _customers = list;
        _loading = false;
      });
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.customers(
              repo: repo,
              uiLocale: session.uiLocale,
              customers: list,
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

  Future<void> _addCustomer() async {
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Customer'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Customer Name')),
            const SizedBox(height: 8),
            TextField(
              controller: phoneCtrl,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Phone (Optional)'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Save')),
        ],
      ),
    );
    if (ok == true && nameCtrl.text.trim().isNotEmpty) {
      await ref.read(apiClientProvider).createCustomer(
            name: nameCtrl.text.trim(),
            phone: phoneCtrl.text.trim().isEmpty ? null : phoneCtrl.text.trim(),
          );
      await _load();
    }
    nameCtrl.dispose();
    phoneCtrl.dispose();
  }

  Future<void> _showHistory(CustomerBalance c) async {
    final txs = await ref.read(apiClientProvider).getCustomerTransactions(c.id);
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: MandliColors.surfaceCard,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(MandliRadii.sheet)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(16),
        child: ListView(
          shrinkWrap: true,
          children: [
            Text('${c.name} — History', style: Theme.of(ctx).textTheme.titleMedium),
            const Divider(height: 16),
            if (txs.isEmpty)
              const Padding(padding: EdgeInsets.all(12), child: Text('No entries yet.'))
            else
              ...txs.map((t) => ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: Text(t.rawUtterance.isNotEmpty ? t.rawUtterance : t.type),
                    subtitle: Text(MandliFormatters.formatDateTime(t.createdAt)),
                    trailing: Text(
                      MandliFormatters.formatInr(t.totalAmountPaise),
                      style: MandliTheme.tabularNumber(fontSize: 14),
                    ),
                  )),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final pack = ref.watch(languageRepoProvider).packFor(session.uiLocale);
    final filtered = _customers.where((c) {
      if (_search.isEmpty) return true;
      return c.name.toLowerCase().contains(_search.toLowerCase()) ||
          (c.phone ?? '').contains(_search);
    }).toList();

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
                    Text(pack.tr('customersTitle'), style: Theme.of(context).textTheme.headlineSmall),
                    Text(pack.tr('customersSubtitle'), style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
              ),
              ElevatedButton.icon(
                onPressed: _addCustomer,
                icon: const Icon(Icons.person_add_alt, size: 18),
                label: Text(pack.tr('addCustomer')),
              ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: pack.tr('searchPlaceholder'),
            ),
            onChanged: (v) => setState(() => _search = v),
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
          if (_loading && _customers.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (filtered.isEmpty && _error == null)
            EmptyStateCard(
              icon: Icons.people_outline,
              title: pack.tr('customersTitle'),
              subtitle: pack.tr('noMatchingEntries'),
            )
          else
            ...filtered.map((c) {
              final hasDue = c.outstandingPaise > 0;
              return Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    onTap: () => _showHistory(c),
                    leading: CircleAvatar(
                      backgroundColor: MandliColors.surfaceSubtle,
                      child: Text(
                        c.name.isNotEmpty ? c.name[0].toUpperCase() : '?',
                        style: const TextStyle(
                            color: MandliColors.brandPrimary, fontWeight: FontWeight.w700),
                      ),
                    ),
                    title: Text(c.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text(c.phone ?? pack.tr('txHistory')),
                    trailing: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          MandliFormatters.formatInr(c.outstandingPaise),
                          style: MandliTheme.tabularNumber(
                            fontSize: 15,
                            color: hasDue
                                ? MandliColors.creditTerracotta
                                : MandliColors.positiveEmerald,
                          ),
                        ),
                        Text(
                          hasDue ? pack.tr('dueLabel') : pack.tr('settledLabel'),
                          style: TextStyle(
                            fontSize: 11,
                            color: hasDue
                                ? MandliColors.creditTerracotta
                                : MandliColors.positiveEmerald,
                          ),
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
