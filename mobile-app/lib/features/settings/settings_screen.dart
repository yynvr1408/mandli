import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/intention_controller.dart';
import '../shared/mandli_widgets.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  final TextEditingController _phraseCtrl = TextEditingController();
  final TextEditingController _canonicalCtrl = TextEditingController();
  final TextEditingController _apiUrlCtrl = TextEditingController();

  List<DialectAlias> _aliases = const [];
  List<Map<String, dynamic>> _businessTypes = const [];
  AiStatus? _aiStatus;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _phraseCtrl.dispose();
    _canonicalCtrl.dispose();
    _apiUrlCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final session = ref.read(appSessionProvider);
    _apiUrlCtrl.text = session.apiBaseUrl;
    try {
      final api = ref.read(apiClientProvider);
      final results = await Future.wait([
        api.getDialectAliases(),
        api.getShops(),
        api.getAiStatus(),
      ]);
      if (!mounted) return;
      final aliases = results[0] as List<DialectAlias>;
      final shops = results[1] as Map<String, dynamic>;
      final ai = results[2] as AiStatus;
      final repo = ref.read(languageRepoProvider);
      setState(() {
        _aliases = aliases;
        _businessTypes = (shops['available_business_types'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()
            .toList();
        _aiStatus = ai;
        _loading = false;
      });
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.settings(
              repo: repo,
              uiLocale: session.uiLocale,
              shopName: session.shopName,
            ),
          );
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);
    final notifier = ref.read(appSessionProvider.notifier);

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(pack.tr('settingsTitle'), style: Theme.of(context).textTheme.headlineSmall),
          Text(pack.tr('settingsSubtitle'), style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 12),

          // Store Profile & Business Type
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(pack.tr('storeProfile'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 6),
                  Text(session.shopName, style: const TextStyle(fontWeight: FontWeight.w600)),
                  Text('Workspace ID: ${session.shopId}',
                      style: Theme.of(context).textTheme.bodySmall),
                  if (_businessTypes.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _businessTypes.map((bt) {
                        final id = (bt['business_type'] ?? bt['id'] ?? '').toString();
                        final label = (bt['display_name'] ?? bt['label'] ?? id).toString();
                        final selected = id == session.businessType;
                        return ChoiceChip(
                          selected: selected,
                          label: Text(label),
                          selectedColor: MandliColors.brandPrimary,
                          labelStyle: TextStyle(
                            color: selected ? Colors.white : MandliColors.inkPrimary,
                          ),
                          onSelected: (_) => notifier.setBusinessType(id),
                        );
                      }).toList(),
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),

          // 23-Language Selector
          Card(
            child: ListTile(
              title: Text(pack.tr('appVoiceLanguage')),
              subtitle: Text('${pack.nativeName} (${pack.name})'),
              trailing: ElevatedButton(
                onPressed: () => LanguagePickerModal.show(context),
                child: Text(pack.tr('chooseLanguage')),
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Learned Dialect Words
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(pack.tr('learnedWordsTitle'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _phraseCtrl,
                          decoration: const InputDecoration(hintText: 'Local word (e.g. chana)'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: _canonicalCtrl,
                          decoration: const InputDecoration(hintText: 'Matches item (e.g. Chana Dal)'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ElevatedButton(
                    onPressed: () async {
                      if (_phraseCtrl.text.trim().isEmpty || _canonicalCtrl.text.trim().isEmpty) {
                        return;
                      }
                      await ref.read(apiClientProvider).addDialectAlias(
                            aliasPhrase: _phraseCtrl.text.trim(),
                            targetType: 'item',
                            canonicalValue: _canonicalCtrl.text.trim(),
                          );
                      _phraseCtrl.clear();
                      _canonicalCtrl.clear();
                      await _load();
                    },
                    child: Text(pack.tr('save')),
                  ),
                  if (_aliases.isNotEmpty) ...[
                    const Divider(height: 18),
                    ..._aliases.map(
                      (a) => ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        title: Text('${a.aliasPhrase} → ${a.canonicalValue}'),
                        subtitle: Text('${a.targetType} · used ${a.usageCount}x'),
                        trailing: IconButton(
                          icon: const Icon(Icons.delete_outline, size: 18),
                          onPressed: () async {
                            await ref.read(apiClientProvider).deleteDialectAlias(a.id);
                            await _load();
                          },
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Backend Connection & AI Engine Status
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Backend & Voice Cloud',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                  if (_aiStatus != null) ...[
                    const SizedBox(height: 4),
                    Text(_aiStatus!.notice, style: Theme.of(context).textTheme.bodySmall),
                  ],
                  const SizedBox(height: 8),
                  TextField(
                    controller: _apiUrlCtrl,
                    decoration: const InputDecoration(labelText: 'API Base URL'),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: [
                      OutlinedButton(
                        onPressed: () => notifier.setApiBaseUrl(_apiUrlCtrl.text),
                        child: Text(pack.tr('save')),
                      ),
                      TextButton(
                        onPressed: () async {
                          await ref.read(apiClientProvider).resetDemoData();
                          notifier.bumpRefresh();
                        },
                        child: Text(pack.tr('resetSampleData')),
                      ),
                    ],
                  ),
                  if (_loading) const LinearProgressIndicator(),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
