import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/intention_controller.dart';
import '../shared/mandli_widgets.dart';

class GroupBuyScreen extends ConsumerStatefulWidget {
  const GroupBuyScreen({super.key});

  @override
  ConsumerState<GroupBuyScreen> createState() => _GroupBuyScreenState();
}

class _GroupBuyScreenState extends ConsumerState<GroupBuyScreen> {
  GroupBuyingOverview? _overview;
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
      final data = await ref.read(apiClientProvider).getGroupBuying();
      if (!mounted) return;
      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      setState(() {
        _overview = data;
        _loading = false;
      });
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.groupBuy(
              repo: repo,
              uiLocale: session.uiLocale,
              overview: data,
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

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(pack.tr('groupBuyTitle'), style: Theme.of(context).textTheme.headlineSmall),
          Text(pack.tr('groupBuySubtitle'), style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 12),
          if (_error != null)
            LoadErrorBanner(
              message: _error!,
              onRetry: _load,
              retryLabel: pack.tr('retryAction'),
              onOpenSettings: () => context.go('/settings'),
              settingsLabel: pack.tr('navSettings'),
            ),
          if (_loading && _overview == null)
            const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
          else if (_overview != null) ...[
            if (_overview!.disclaimer.isNotEmpty)
              Card(
                color: MandliColors.surfaceSubtle,
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Text(_overview!.disclaimer, style: const TextStyle(fontSize: 12)),
                ),
              ),
            const SizedBox(height: 12),
            ..._overview!.opportunities.map((opp) {
              final joined = opp.status == 'approved';
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                repo.translateItem(opp.itemName, session.uiLocale),
                                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                              ),
                            ),
                            StatusChipBadge(
                              label: joined ? pack.tr('joinedGroupOrder') : pack.tr('activePools'),
                              background: joined ? MandliColors.emeraldTint : MandliColors.surfaceSubtle,
                              foreground:
                                  joined ? MandliColors.positiveEmerald : MandliColors.inkSecondary,
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${opp.wholesalerName} · Pooled ${opp.pooledQuantity} ${opp.unit}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              '${pack.tr('estSavings')}: ${MandliFormatters.formatInr(opp.estimatedSavingsPaise)}',
                              style: MandliTheme.tabularNumber(
                                fontSize: 15,
                                color: MandliColors.positiveEmerald,
                              ),
                            ),
                            ElevatedButton(
                              onPressed: () async {
                                final updated = await ref
                                    .read(apiClientProvider)
                                    .toggleGroupApproval(opp.id, !joined);
                                if (mounted) setState(() => _overview = updated);
                              },
                              child: Text(
                                joined ? pack.tr('joinedGroupOrder') : pack.tr('joinGroupOrder'),
                              ),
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
        ],
      ),
    );
  }
}
