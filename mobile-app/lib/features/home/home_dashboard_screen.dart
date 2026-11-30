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

class HomeDashboardScreen extends ConsumerStatefulWidget {
  const HomeDashboardScreen({super.key});

  @override
  ConsumerState<HomeDashboardScreen> createState() => _HomeDashboardScreenState();
}

class _HomeDashboardScreenState extends ConsumerState<HomeDashboardScreen> {
  DailySummary? _summary;
  List<Transaction> _transactions = const [];
  PaymentsOverview? _payments;
  String? _loadError;
  bool _loading = true;
  bool _hearingHisaab = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    if (!mounted) return;
    setState(() {
      _loading = true;
      _loadError = null;
    });

    try {
      final api = ref.read(apiClientProvider);
      final results = await Future.wait([
        api.getDailySummary(),
        api.getTransactions(limit: 30),
        api.getPaymentsOverview(),
      ]);
      if (!mounted) return;
      final sum = results[0] as DailySummary;
      final txs = results[1] as List<Transaction>;
      final pay = results[2] as PaymentsOverview;

      setState(() {
        _summary = sum;
        _transactions = txs;
        _payments = pay;
        _loading = false;
      });

      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.home(
              repo: repo,
              uiLocale: session.uiLocale,
              summary: sum,
            ),
          );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadError = e.toString();
      });
    }
  }

  Future<void> _hearHisaab() async {
    final bus = ref.read(audioOutputBusProvider);
    final session = ref.read(appSessionProvider);
    final repo = ref.read(languageRepoProvider);
    final voiceLang = repo.voiceLocaleFor(session.uiLocale);

    bus.preemptAutoVoice();
    setState(() => _hearingHisaab = true);

    try {
      final api = ref.read(apiClientProvider);
      final briefing = await api.getSpokenBriefing(voiceLang);
      if (!mounted) return;
      await bus.speakSmart(
        briefing.briefingText,
        locale: voiceLang,
        isOnline: session.isOnline,
        source: SpeechSource.user,
      );
    } catch (_) {
      final fallback = ref.read(appSessionProvider).currentIntention?.spokenText ??
          'Unable to fetch latest briefing offline.';
      await bus.speakSmart(
        fallback,
        locale: voiceLang,
        isOnline: false,
        source: SpeechSource.user,
      );
    } finally {
      if (mounted) setState(() => _hearingHisaab = false);
    }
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
    final notifier = ref.read(appSessionProvider.notifier);

    final quickLocales = const [
      'en-IN',
      'te-IN',
      'hi-IN',
      'ta-IN',
      'kn-IN',
      'bn-IN',
      'mr-IN',
      'gu-IN',
      'ur-IN',
    ];

    return RefreshIndicator(
      onRefresh: _load,
      color: MandliColors.brandPrimary,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Quick 23-Language + Location Strip
          Card(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              child: Wrap(
                spacing: 6,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  ActionChip(
                    avatar: const Icon(Icons.my_location, size: 15, color: MandliColors.brandPrimary),
                    label: Text(pack.tr('useLocation'), style: const TextStyle(fontSize: 12)),
                    backgroundColor: MandliColors.emeraldTint,
                    side: BorderSide.none,
                    onPressed: () => notifier.detectLanguageByLocation(),
                  ),
                  ...quickLocales.map((loc) {
                    final lp = repo.packFor(loc);
                    final active = loc == session.uiLocale;
                    return ChoiceChip(
                      selected: active,
                      label: Text(lp.nativeName, style: const TextStyle(fontSize: 12)),
                      selectedColor: MandliColors.brandPrimary,
                      backgroundColor: MandliColors.surfaceSubtle,
                      side: BorderSide.none,
                      labelStyle: TextStyle(
                        color: active ? Colors.white : MandliColors.inkPrimary,
                        fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                      ),
                      onSelected: (_) => notifier.setUiLocale(loc),
                    );
                  }),
                  OutlinedButton(
                    onPressed: () => LanguagePickerModal.show(context),
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      minimumSize: Size.zero,
                    ),
                    child: const Text('All 23', style: TextStyle(fontSize: 12)),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Hero Voice Banner (Clean Enterprise Fintech `#04432F`)
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: MandliColors.brandPrimary,
              borderRadius: BorderRadius.circular(MandliRadii.card),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                StatusChipBadge(
                  label: 'తెలుగు · हिन्दी · English Voice',
                  background: Colors.white.withValues(alpha: 0.14),
                  foreground: Colors.white,
                  icon: Icons.graphic_eq,
                ),
                const SizedBox(height: 10),
                Text(
                  pack.tr('heroTitle'),
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -0.3,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  pack.tr('heroSubtitle'),
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.85),
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 14),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    ElevatedButton.icon(
                      onPressed: () => context.go('/counter'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.white,
                        foregroundColor: MandliColors.brandPrimary,
                      ),
                      icon: const Icon(Icons.mic_rounded, size: 18),
                      label: Text(pack.tr('startCoreFlow', 'Demo Core Flow (Speak → Save)')),
                    ),
                    OutlinedButton.icon(
                      onPressed: _hearingHisaab ? null : _hearHisaab,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: Colors.white,
                        side: BorderSide(color: Colors.white.withValues(alpha: 0.35)),
                      ),
                      icon: Icon(
                        _hearingHisaab ? Icons.hourglass_top : Icons.volume_up,
                        size: 18,
                      ),
                      label: Text(pack.tr('hearHisaab')),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          if (_loadError != null)
            LoadErrorBanner(
              message: _loadError!,
              onRetry: _load,
              retryLabel: pack.tr('retryAction', 'Retry'),
              onOpenSettings: () => context.go('/settings'),
              settingsLabel: pack.tr('navSettings'),
            ),

          if (_loading && _summary == null)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_summary != null) ...[
            // 4 Core KPI Metrics Grid
            LayoutBuilder(
              builder: (context, c) {
                final cols = c.maxWidth > 620 ? 4 : 2;
                const spacing = 10.0;
                final cardWidth = (c.maxWidth - spacing * (cols - 1)) / cols;
                return Wrap(
                  spacing: spacing,
                  runSpacing: spacing,
                  children: [
                    _KpiCard(
                      width: cardWidth,
                      label: pack.tr('todaySales'),
                      value: MandliFormatters.formatInr(_summary!.totalSalesPaise),
                      sublabel: '${_summary!.realCount + _summary!.simulatedCount} entries',
                      accentColor: MandliColors.brandPrimary,
                    ),
                    _KpiCard(
                      width: cardWidth,
                      label: pack.tr('cashCollected'),
                      value: MandliFormatters.formatInr(_summary!.cashCollectedPaise),
                      sublabel: pack.tr('kpiCashSub'),
                      accentColor: MandliColors.positiveEmerald,
                    ),
                    _KpiCard(
                      width: cardWidth,
                      label: pack.tr('pendingUdhaar'),
                      value: MandliFormatters.formatInr(_summary!.outstandingCreditPaise),
                      sublabel: 'Credit balance due',
                      accentColor: MandliColors.creditTerracotta,
                    ),
                    _KpiCard(
                      width: cardWidth,
                      label: pack.tr('lowStockItems'),
                      value: '${_summary!.lowStockItems.length}',
                      sublabel:
                          '${pack.tr('todayExpenses')}: ${MandliFormatters.formatInr(_summary!.totalExpensesPaise)}',
                      accentColor: MandliColors.inkPrimary,
                    ),
                  ],
                );
              },
            ),
            const SizedBox(height: 12),

            // 7-Day Cashflow Summary Chart Card
            _SevenDayFlowCard(
              title: pack.tr('cashflowTitle'),
              subtitle: pack.tr('cashflowSubtitle'),
              cashLabel: pack.tr('cashInLabel'),
              udhaarLabel: pack.tr('udhaarGivenLabel'),
              transactions: _transactions,
            ),
            const SizedBox(height: 12),

            // Live UPI Feed + Recent Transactions
            if (_payments != null)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              pack.tr('liveUpiFeed'),
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                          ),
                          TextButton(
                            onPressed: () => context.go('/upi-alerts'),
                            child: Text('${pack.tr('navUpi')} →'),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      if (_payments!.events.isEmpty)
                        Text(pack.tr('synced'), style: Theme.of(context).textTheme.bodySmall)
                      else
                        ..._payments!.events.take(2).map(
                              (ev) => ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                leading: const CircleAvatar(
                                  backgroundColor: MandliColors.emeraldTint,
                                  child: Icon(Icons.qr_code_2,
                                      size: 18, color: MandliColors.positiveEmerald),
                                ),
                                title: Text(ev.payerName),
                                subtitle: Text('${ev.provider} · ${ev.status}'),
                                trailing: Text(
                                  MandliFormatters.formatInr(ev.amountPaise),
                                  style: MandliTheme.tabularNumber(
                                    fontSize: 14,
                                    color: MandliColors.positiveEmerald,
                                  ),
                                ),
                              ),
                            ),
                    ],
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
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            pack.tr('recentTx'),
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                        ),
                        TextButton(
                          onPressed: () => context.go('/ledger'),
                          child: Text('${pack.tr('navLedger')} →'),
                        ),
                      ],
                    ),
                    const Divider(height: 12),
                    if (_transactions.isEmpty)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        child: Text(pack.tr('noMatchingEntries')),
                      )
                    else
                      ..._transactions.take(5).map((tx) {
                        final isCredit = tx.type == 'credit_sale';
                        return ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            tx.customerName?.isNotEmpty == true
                                ? '${repo.translateIntent(tx.type, session.uiLocale)} · ${tx.customerName}'
                                : repo.translateIntent(tx.type, session.uiLocale),
                            style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                          ),
                          subtitle: Text(
                            tx.rawUtterance.isNotEmpty
                                ? tx.rawUtterance
                                : MandliFormatters.formatDateTime(tx.createdAt),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12),
                          ),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                MandliFormatters.formatInr(tx.totalAmountPaise),
                                style: MandliTheme.tabularNumber(
                                  fontSize: 14,
                                  color: isCredit
                                      ? MandliColors.creditTerracotta
                                      : MandliColors.positiveEmerald,
                                ),
                              ),
                              IconButton(
                                icon: const Icon(Icons.receipt_outlined, size: 18),
                                tooltip: pack.tr('openReceipt'),
                                onPressed: () => CustomerReceiptDialog.show(context, tx),
                              ),
                            ],
                          ),
                        );
                      }),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _KpiCard extends StatelessWidget {
  const _KpiCard({
    required this.width,
    required this.label,
    required this.value,
    required this.sublabel,
    required this.accentColor,
  });

  final double width;
  final String label;
  final String value;
  final String sublabel;
  final Color accentColor;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  color: MandliColors.inkSecondary,
                  fontWeight: FontWeight.w500,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                value,
                style: MandliTheme.tabularNumber(
                  fontSize: 20,
                  color: accentColor,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                sublabel,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 11, color: MandliColors.inkMuted),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SevenDayFlowCard extends StatelessWidget {
  const _SevenDayFlowCard({
    required this.title,
    required this.subtitle,
    required this.cashLabel,
    required this.udhaarLabel,
    required this.transactions,
  });

  final String title;
  final String subtitle;
  final String cashLabel;
  final String udhaarLabel;
  final List<Transaction> transactions;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final days = List.generate(7, (idx) {
      final d = DateTime(now.year, now.month, now.day).subtract(Duration(days: 6 - idx));
      return d;
    });

    final cashBuckets = List<int>.filled(7, 0);
    final udhaarBuckets = List<int>.filled(7, 0);

    for (final tx in transactions.where((t) => t.status == 'committed')) {
      final dt = DateTime.tryParse(tx.createdAt)?.toLocal();
      if (dt == null) continue;
      final txDate = DateTime(dt.year, dt.month, dt.day);
      final i = days.indexWhere((d) => d == txDate);
      if (i >= 0) {
        if (tx.type == 'sale' || tx.type == 'repayment') {
          cashBuckets[i] += tx.totalAmountPaise;
        } else if (tx.type == 'credit_sale') {
          udhaarBuckets[i] += tx.totalAmountPaise;
        }
      }
    }

    final maxVal = [
      ...cashBuckets,
      ...udhaarBuckets,
      100,
    ].reduce((a, b) => a > b ? a : b);

    const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: Theme.of(context).textTheme.titleMedium),
            Text(subtitle, style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: 10),
            Wrap(
              spacing: 14,
              runSpacing: 4,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(width: 10, height: 10, color: MandliColors.brandPrimary),
                    const SizedBox(width: 5),
                    Text(cashLabel, style: const TextStyle(fontSize: 11)),
                  ],
                ),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(width: 10, height: 10, color: MandliColors.creditTerracotta),
                    const SizedBox(width: 5),
                    Text(udhaarLabel, style: const TextStyle(fontSize: 11)),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 14),
            SizedBox(
              height: 110,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: List.generate(7, (i) {
                  final cashFrac = (cashBuckets[i] / maxVal).clamp(0.06, 1.0);
                  final creditFrac = (udhaarBuckets[i] / maxVal).clamp(0.06, 1.0);
                  final label = weekdays[(days[i].weekday - 1) % 7];
                  return Column(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Container(
                            width: 11,
                            height: 76 * cashFrac,
                            decoration: BoxDecoration(
                              color: MandliColors.brandPrimary,
                              borderRadius: BorderRadius.circular(3),
                            ),
                          ),
                          const SizedBox(width: 3),
                          Container(
                            width: 11,
                            height: 76 * creditFrac,
                            decoration: BoxDecoration(
                              color: MandliColors.creditTerracotta,
                              borderRadius: BorderRadius.circular(3),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(label, style: const TextStyle(fontSize: 10, color: MandliColors.inkMuted)),
                    ],
                  );
                }),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
