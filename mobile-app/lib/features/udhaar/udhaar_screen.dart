import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';
import 'package:uuid/uuid.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/audio_output_bus.dart';
import '../../services/voice/intention_controller.dart';
import '../shared/mandli_widgets.dart';

class UdhaarScreen extends ConsumerStatefulWidget {
  const UdhaarScreen({super.key});

  @override
  ConsumerState<UdhaarScreen> createState() => _UdhaarScreenState();
}

class _UdhaarScreenState extends ConsumerState<UdhaarScreen> {
  static const Uuid _uuid = Uuid();

  List<CustomerBalance> _debtors = const [];
  List<Reminder> _reminders = const [];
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
        api.getDebtors(),
        api.getReminders(),
      ]);
      if (!mounted) return;
      final debtors = results[0] as List<CustomerBalance>;
      final reminders = results[1] as List<Reminder>;
      setState(() {
        _debtors = debtors;
        _reminders = reminders;
        _loading = false;
      });

      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.udhaar(repo: repo, uiLocale: session.uiLocale, debtors: debtors),
          );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
      });
    }
  }

  Future<void> _recordPayment(CustomerBalance debtor) async {
    final locale = ref.read(appSessionProvider).uiLocale;
    String loc(String en, String hi, String te) =>
        locale.startsWith('te') ? te : (locale.startsWith('hi') ? hi : en);

    final amountCtrl = TextEditingController(
      text: (debtor.outstandingPaise / 100.0).toStringAsFixed(0),
    );
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('${loc('Record Payment', 'भुगतान दर्ज करें', 'చెల్లింపు నమోదు')} · ${debtor.name}'),
        content: TextField(
          controller: amountCtrl,
          keyboardType: TextInputType.number,
          decoration: InputDecoration(
            labelText: loc('Amount Received (₹)', 'मिली राशि (₹)', 'వచ్చిన మొత్తం (₹)'),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(loc('Cancel', 'रद्द करें', 'రద్దు')),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(loc('Save', 'सेव करें', 'సేవ్')),
          ),
        ],
      ),
    );
    if (ok == true) {
      final val = double.tryParse(amountCtrl.text.trim());
      if (val != null && val > 0) {
        final session = ref.read(appSessionProvider);
        await ref.read(apiClientProvider).createTransaction(
              operationId: _uuid.v4(),
              type: 'repayment',
              customerId: debtor.id,
              customerName: debtor.name,
              totalAmountPaise: (val * 100).round(),
              language: session.uiLocale,
              sourceMode: 'manual',
              notes: 'Udhaar repayment from ${debtor.name}',
            );
        ref.read(appSessionProvider.notifier).bumpRefresh();
        await _load();
      }
    }
    amountCtrl.dispose();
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
    final voiceLang = repo.voiceLocaleFor(session.uiLocale);
    final totalDue = _debtors.fold<int>(0, (s, d) => s + d.outstandingPaise);

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(pack.tr('udhaarTitle'), style: Theme.of(context).textTheme.headlineSmall),
          Text(pack.tr('udhaarSubtitle'), style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 12),
          Card(
            color: MandliColors.creditTint,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(pack.tr('pendingUdhaar'),
                          style: const TextStyle(
                              fontSize: 12,
                              color: MandliColors.creditTerracotta,
                              fontWeight: FontWeight.w600)),
                      const SizedBox(height: 4),
                      Text(
                        MandliFormatters.formatInr(totalDue),
                        style: MandliTheme.tabularNumber(
                          fontSize: 22,
                          color: MandliColors.creditTerracotta,
                        ),
                      ),
                    ],
                  ),
                  Text('${_debtors.length} ${pack.tr('withUdhaar')}',
                      style: const TextStyle(fontWeight: FontWeight.w600)),
                ],
              ),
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
          if (_loading && _debtors.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else ...[
            Text(pack.tr('pendingBalancesTitle'), style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            if (_debtors.isEmpty && _error == null)
              EmptyStateCard(
                icon: Icons.verified_outlined,
                title: pack.tr('settledLabel'),
                subtitle: session.uiLocale.startsWith('te')
                    ? 'ప్రస్తుతం ఏ కస్టమర్‌పైనా బాకీ లేదు.'
                    : session.uiLocale.startsWith('hi')
                        ? 'अभी किसी ग्राहक पर उधार बाकी नहीं है।'
                        : 'No customer credit balances are currently pending.',
              ),
            ..._debtors.map((d) {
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
                            Expanded(
                              child: Text(d.name,
                                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                            ),
                            Text(
                              MandliFormatters.formatInr(d.outstandingPaise),
                              style: MandliTheme.tabularNumber(
                                fontSize: 17,
                                color: MandliColors.creditTerracotta,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            ElevatedButton.icon(
                              onPressed: () => _recordPayment(d),
                              icon: const Icon(Icons.payments_outlined, size: 16),
                              label: Text(pack.tr('recordPayment')),
                            ),
                            OutlinedButton.icon(
                              onPressed: () async {
                                await ref
                                    .read(apiClientProvider)
                                    .createReminder(d.id, voiceLang);
                                await _load();
                              },
                              icon: const Icon(Icons.mark_chat_unread_outlined, size: 16),
                              label: Text(pack.tr('draftReminder')),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }),
            if (_reminders.isNotEmpty) ...[
              const SizedBox(height: 14),
              Text(
                session.uiLocale.startsWith('te')
                    ? 'రిమైండర్ డ్రాఫ్ట్‌లు'
                    : session.uiLocale.startsWith('hi')
                        ? 'रिमाइंडर ड्राफ्ट'
                        : 'Reminder Drafts',
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              ..._reminders.map((r) {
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
                              Text(r.customerName,
                                  style: const TextStyle(fontWeight: FontWeight.w700)),
                              StatusChipBadge(
                                label: r.status.toUpperCase(),
                                background: r.status == 'approved'
                                    ? MandliColors.emeraldTint
                                    : MandliColors.surfaceSubtle,
                                foreground: r.status == 'approved'
                                    ? MandliColors.positiveEmerald
                                    : MandliColors.inkSecondary,
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(r.draftText, style: const TextStyle(fontSize: 13)),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              if (r.status == 'draft')
                                ElevatedButton(
                                  onPressed: () async {
                                    await ref.read(apiClientProvider).approveReminder(r.id);
                                    await _load();
                                  },
                                  child: Text(pack.tr('approve')),
                                ),
                              OutlinedButton.icon(
                                onPressed: () {
                                  ref.read(audioOutputBusProvider).speakSmart(
                                        r.draftText,
                                        locale: r.language,
                                        isOnline: session.isOnline,
                                        source: SpeechSource.user,
                                      );
                                },
                                icon: const Icon(Icons.volume_up_outlined, size: 16),
                                label: Text(pack.tr('playVoiceNote')),
                              ),
                              OutlinedButton.icon(
                                onPressed: () =>
                                    SharePlus.instance.share(ShareParams(text: r.draftText)),
                                icon: const Icon(Icons.share, size: 16),
                                label: Text(pack.tr('shareWhatsapp')),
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
        ],
      ),
    );
  }
}
