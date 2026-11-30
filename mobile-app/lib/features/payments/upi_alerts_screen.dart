import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/audio_output_bus.dart';
import '../../services/voice/intention_controller.dart';
import '../shared/mandli_widgets.dart';

class UpiAlertsScreen extends ConsumerStatefulWidget {
  const UpiAlertsScreen({super.key});

  @override
  ConsumerState<UpiAlertsScreen> createState() => _UpiAlertsScreenState();
}

class _UpiAlertsScreenState extends ConsumerState<UpiAlertsScreen> {
  final TextEditingController _upiCtrl = TextEditingController();
  PaymentsOverview? _overview;
  bool _soundboxEnabled = true;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _upiCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (!mounted) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      final voiceLang = repo.voiceLocaleFor(session.uiLocale);
      final ov = await ref.read(apiClientProvider).getPaymentsOverview(language: voiceLang);
      if (!mounted) return;
      _upiCtrl.text = ov.account.upiId;
      setState(() {
        _overview = ov;
        _soundboxEnabled = ov.account.soundboxEnabled;
        _loading = false;
      });
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.upiAlerts(
              repo: repo,
              uiLocale: session.uiLocale,
              events: ov.events,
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

  Future<void> _testAlert() async {
    final session = ref.read(appSessionProvider);
    final voiceLang = ref.read(languageRepoProvider).voiceLocaleFor(session.uiLocale);
    final res = await ref.read(apiClientProvider).simulateUpiWebhook(
          provider: 'PhonePe',
          payerName: 'Ramesh',
          payerVpa: 'ramesh@ybl',
          amountPaise: 25000,
          language: voiceLang,
        );
    final evJson = res['event'] as Map<String, dynamic>?;
    final fallbackMsg = voiceLang.startsWith('te')
        ? 'ఫోన్ పే ద్వారా రమేష్ నుండి ₹250 అందాయి.'
        : voiceLang.startsWith('hi')
            ? 'फ़ोनपे पर रमेश से ₹250 प्राप्त हुए।'
            : 'Received ₹250 from Ramesh via PhonePe.';
    final spoken = evJson?['announcement_text']?.toString() ?? fallbackMsg;
    if (_soundboxEnabled) {
      await ref.read(audioOutputBusProvider).speakSmart(
            spoken,
            locale: voiceLang,
            isOnline: session.isOnline,
            source: SpeechSource.user,
          );
    }
    ref.read(appSessionProvider.notifier).bumpRefresh();
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);
    final voiceLang = repo.voiceLocaleFor(session.uiLocale);
    final isVoiceLocale = session.uiLocale.startsWith('en') ||
        session.uiLocale.startsWith('hi') ||
        session.uiLocale.startsWith('te');
    final paymentsSubtitle = isVoiceLocale
        ? pack.tr('paymentsSubtitle')
        : 'Demo sample alerts only; a live UPI provider is not connected.';

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(pack.tr('paymentsTitle'), style: Theme.of(context).textTheme.headlineSmall),
          Text(paymentsSubtitle, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 6),
          Text(
            session.uiLocale.startsWith('te')
                ? 'ఇది నమూనా డెమో మాత్రమే. నిజమైన UPI బ్యాంక్ ఫీడ్ ఇంకా కనెక్ట్ కాలేదు.'
                : session.uiLocale.startsWith('hi')
                    ? 'यह नमूना डेमो है। वास्तविक UPI बैंक फ़ीड अभी जुड़ी नहीं है।'
                    : 'Demo only: this sample feed is not connected to real UPI payments.',
            style: Theme.of(context).textTheme.bodySmall?.copyWith(color: MandliColors.creditTerracotta),
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(pack.tr('yourShopUpiId'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _upiCtrl,
                    decoration: InputDecoration(labelText: pack.tr('shopUpiLabel')),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _soundboxEnabled,
                    title: Text(pack.tr('speakIncomingAloud')),
                    onChanged: (v) => setState(() => _soundboxEnabled = v),
                  ),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      ElevatedButton(
                        onPressed: () async {
                          await ref.read(apiClientProvider).updatePaymentAccount(
                                provider: 'All UPI Apps',
                                bankName: _overview?.account.bankName ?? '',
                                accountMasked: _overview?.account.accountMasked ?? '',
                                upiId: _upiCtrl.text.trim(),
                                soundboxEnabled: _soundboxEnabled,
                                soundboxLanguage: voiceLang,
                              );
                          await _load();
                        },
                        child: Text(pack.tr('saveUpiSoundbox')),
                      ),
                      OutlinedButton.icon(
                        onPressed: _testAlert,
                        icon: const Icon(Icons.campaign_outlined, size: 18),
                        label: Text(pack.tr('testSoundboxAlert')),
                      ),
                    ],
                  ),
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
          if (_loading && _overview == null)
            const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
          else if (_overview != null) ...[
            Text(pack.tr('incomingPayments'), style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            if (_overview!.events.isEmpty)
              EmptyStateCard(
                icon: Icons.qr_code_2,
                title: pack.tr('incomingPayments'),
                subtitle: pack.tr('noMatchingEntries'),
              ),
            ..._overview!.events.map((ev) {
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
                            Text(ev.payerName, style: const TextStyle(fontWeight: FontWeight.w700)),
                            Text(
                              MandliFormatters.formatInr(ev.amountPaise),
                              style: MandliTheme.tabularNumber(
                                fontSize: 17,
                                color: MandliColors.positiveEmerald,
                              ),
                            ),
                          ],
                        ),
                        Text(
                          '${ev.provider} · ${ev.status}${ev.isSimulated ? ' · SIMULATED' : ''}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                        if (ev.status == 'pending_review') ...[
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            children: [
                              ElevatedButton(
                                onPressed: () async {
                                  await ref
                                      .read(apiClientProvider)
                                      .applyPaymentEvent(ev.id, applyAs: 'sale');
                                  ref.read(appSessionProvider.notifier).bumpRefresh();
                                  await _load();
                                },
                                child: Text(pack.tr('recordedSaleStatus')),
                              ),
                              OutlinedButton(
                                onPressed: () async {
                                  await ref
                                      .read(apiClientProvider)
                                      .applyPaymentEvent(ev.id, applyAs: 'dismiss');
                                  await _load();
                                },
                                child: Text(pack.tr('dismissedStatus')),
                              ),
                            ],
                          ),
                        ],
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
