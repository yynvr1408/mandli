import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/audio_output_bus.dart';

class LoadErrorBanner extends StatelessWidget {
  const LoadErrorBanner({
    super.key,
    required this.message,
    required this.onRetry,
    this.retryLabel = 'Retry',
    this.onOpenSettings,
    this.settingsLabel,
  });

  final String message;
  final VoidCallback onRetry;
  final String retryLabel;
  final VoidCallback? onOpenSettings;
  final String? settingsLabel;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: MandliColors.dangerTint,
        borderRadius: BorderRadius.circular(MandliRadii.card),
        border: Border.all(color: MandliColors.dangerRed.withValues(alpha: 0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Padding(
                padding: EdgeInsets.only(top: 2),
                child: Icon(Icons.error_outline, color: MandliColors.dangerRed, size: 20),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  message,
                  style: const TextStyle(
                    color: MandliColors.dangerRed,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    height: 1.35,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              if (onOpenSettings != null)
                TextButton.icon(
                  onPressed: onOpenSettings,
                  icon: const Icon(Icons.settings_outlined, size: 15, color: MandliColors.inkPrimary),
                  label: Text(
                    settingsLabel ?? 'Settings',
                    style: const TextStyle(
                      color: MandliColors.inkPrimary,
                      fontWeight: FontWeight.w600,
                      fontSize: 12,
                    ),
                  ),
                ),
              TextButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh, size: 16, color: MandliColors.dangerRed),
                label: Text(
                  retryLabel,
                  style: const TextStyle(
                    color: MandliColors.dangerRed,
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class EmptyStateCard extends StatelessWidget {
  const EmptyStateCard({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.action,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircleAvatar(
              radius: 22,
              backgroundColor: MandliColors.surfaceSubtle,
              child: Icon(icon, size: 22, color: MandliColors.brandPrimary),
            ),
            const SizedBox(height: 10),
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: MandliColors.inkPrimary,
              ),
            ),
            if (subtitle != null && subtitle!.trim().isNotEmpty) ...[
              const SizedBox(height: 4),
              Text(
                subtitle!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12.5, color: MandliColors.inkSecondary),
              ),
            ],
            if (action != null) ...[
              const SizedBox(height: 12),
              action!,
            ],
          ],
        ),
      ),
    );
  }
}

class StatusChipBadge extends StatelessWidget {
  const StatusChipBadge({
    super.key,
    required this.label,
    required this.background,
    required this.foreground,
    this.icon,
  });

  final String label;
  final Color background;
  final Color foreground;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(MandliRadii.badge),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: foreground),
            const SizedBox(width: 4),
          ],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: foreground,
                fontSize: 11,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class LanguagePickerModal extends ConsumerWidget {
  const LanguagePickerModal({super.key});

  static Future<void> show(BuildContext context) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: MandliColors.surfaceCard,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(MandliRadii.sheet)),
      ),
      builder: (_) => const LanguagePickerModal(),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.watch(languageRepoProvider);
    final session = ref.watch(appSessionProvider);
    final notifier = ref.read(appSessionProvider.notifier);
    final pack = repo.packFor(session.uiLocale);

    final voicePacks = repo.packs.where((p) => p.voiceSupported).toList();
    final screenPacks = repo.packs.where((p) => !p.voiceSupported).toList();

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.78,
      maxChildSize: 0.92,
      builder: (context, scrollCtrl) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
          child: ListView(
            controller: scrollCtrl,
            children: [
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 14),
                  decoration: BoxDecoration(
                    color: MandliColors.borderStrong,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
              ),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      pack.tr('chooseLanguage', 'Choose Language'),
                      style: Theme.of(context).textTheme.headlineSmall,
                    ),
                  ),
                  FilledButton.tonalIcon(
                    onPressed: () async {
                      await notifier.detectLanguageByLocation();
                    },
                    icon: const Icon(Icons.my_location, size: 16),
                    label: Text(pack.tr('useLocation', 'Use Location')),
                  ),
                ],
              ),
              if (session.lastLocationNotice != null) ...[
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: MandliColors.emeraldTint,
                    borderRadius: BorderRadius.circular(MandliRadii.control),
                  ),
                  child: Text(
                    session.lastLocationNotice!,
                    style: const TextStyle(
                      fontSize: 12,
                      color: MandliColors.brandPrimary,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 14),
              Text(
                pack.tr('voiceAndScreenReady', 'Voice & Screen Ready'),
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: voicePacks.map((lp) {
                  final active = lp.locale == session.uiLocale;
                  return ChoiceChip(
                    selected: active,
                    label: Text('${lp.nativeName} (${lp.name})'),
                    selectedColor: MandliColors.brandPrimary,
                    labelStyle: TextStyle(
                      color: active ? Colors.white : MandliColors.inkPrimary,
                      fontWeight: FontWeight.w600,
                    ),
                    onSelected: (_) {
                      notifier.setUiLocale(lp.locale);
                      Navigator.of(context).pop();
                    },
                  );
                }).toList(),
              ),
              const SizedBox(height: 16),
              Text(
                'State Presets (India)',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: repo.statePresets.map((sp) {
                  return ActionChip(
                    label: Text(sp.state, style: const TextStyle(fontSize: 12)),
                    backgroundColor: MandliColors.surfaceSubtle,
                    onPressed: () {
                      notifier.setUiLocale(sp.locale);
                      Navigator.of(context).pop();
                    },
                  );
                }).toList(),
              ),
              const SizedBox(height: 16),
              Text(
                '${pack.tr('moreScreenLanguages', 'More Screen Languages')} (22 Scheduled Languages)',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: screenPacks.map((lp) {
                  final active = lp.locale == session.uiLocale;
                  return ChoiceChip(
                    selected: active,
                    label: Text('${lp.nativeName} · ${lp.name}'),
                    selectedColor: MandliColors.brandPrimary,
                    labelStyle: TextStyle(
                      color: active ? Colors.white : MandliColors.inkPrimary,
                      fontSize: 12,
                    ),
                    onSelected: (_) {
                      notifier.setUiLocale(lp.locale);
                      Navigator.of(context).pop();
                    },
                  );
                }).toList(),
              ),
            ],
          ),
        );
      },
    );
  }
}

class CustomerReceiptDialog extends ConsumerStatefulWidget {
  const CustomerReceiptDialog({
    super.key,
    required this.transaction,
  });

  final Transaction transaction;

  static Future<void> show(BuildContext context, Transaction tx) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: MandliColors.surfaceCard,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(MandliRadii.sheet)),
      ),
      builder: (_) => CustomerReceiptDialog(transaction: tx),
    );
  }

  @override
  ConsumerState<CustomerReceiptDialog> createState() => _CustomerReceiptDialogState();
}

class _CustomerReceiptDialogState extends ConsumerState<CustomerReceiptDialog> {
  bool _copied = false;

  String _receiptSummaryText() {
    final session = ref.read(appSessionProvider);
    final repo = ref.read(languageRepoProvider);
    final tx = widget.transaction;
    final pack = repo.packFor(session.uiLocale);
    final amt = MandliFormatters.formatInr(tx.totalAmountPaise);
    final typeLabel = repo.translateIntent(tx.type, session.uiLocale);

    final lines = <String>[
      session.shopName,
      '${pack.tr('digitalStoreReceipt')}: $typeLabel',
      'Ref: #${tx.operationId.substring(0, tx.operationId.length.clamp(0, 8)).toUpperCase()}',
      'Date: ${MandliFormatters.formatDateTime(tx.createdAt)}',
      if (tx.customerName != null && tx.customerName!.isNotEmpty)
        '${pack.tr('customerLabel')}: ${tx.customerName}',
      if (tx.items.isNotEmpty)
        ...tx.items.map(
          (it) =>
              '- ${repo.translateItem(it.itemName, session.uiLocale)} (${it.quantity} ${it.unit}): ${MandliFormatters.formatInr(it.lineTotalPaise)}',
        ),
      '${pack.tr('billTotal')}: $amt',
      if (tx.notes != null && tx.notes!.isNotEmpty) 'Note: ${tx.notes}',
    ];
    return lines.join('\n');
  }

  Future<void> _printPdf() async {
    final session = ref.read(appSessionProvider);
    final tx = widget.transaction;
    final amt = MandliFormatters.formatInr(tx.totalAmountPaise);

    final doc = pw.Document();
    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.roll80,
        build: (ctx) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            pw.Text(
              session.shopName,
              style: pw.TextStyle(fontSize: 13, fontWeight: pw.FontWeight.bold),
            ),
            pw.SizedBox(height: 4),
            pw.Text('Receipt #${tx.operationId.substring(0, tx.operationId.length.clamp(0, 8))}'),
            pw.Text(MandliFormatters.formatDateTime(tx.createdAt)),
            pw.Divider(),
            if (tx.customerName != null && tx.customerName!.isNotEmpty)
              pw.Text('Customer: ${tx.customerName}'),
            if (tx.items.isNotEmpty)
              ...tx.items.map(
                (it) => pw.Row(
                  mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                  children: [
                    pw.Expanded(child: pw.Text('${it.itemName} (${it.quantity} ${it.unit})')),
                    pw.Text(MandliFormatters.formatInr(it.lineTotalPaise)),
                  ],
                ),
              )
            else
              pw.Text(tx.rawUtterance),
            pw.Divider(),
            pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Text('TOTAL', style: pw.TextStyle(fontWeight: pw.FontWeight.bold)),
                pw.Text(amt, style: pw.TextStyle(fontWeight: pw.FontWeight.bold)),
              ],
            ),
          ],
        ),
      ),
    );
    await Printing.layoutPdf(onLayout: (_) => doc.save());
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);
    final tx = widget.transaction;
    final amt = MandliFormatters.formatInr(tx.totalAmountPaise);

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      pack.tr('digitalStoreReceipt'),
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    Text(
                      '${session.shopName} · ${MandliFormatters.formatDateTime(tx.createdAt)}',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close),
              ),
            ],
          ),
          const Divider(height: 20),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: MandliColors.surfaceSubtle,
              borderRadius: BorderRadius.circular(MandliRadii.card),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  repo.translateIntent(tx.type, session.uiLocale),
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    color: MandliColors.brandPrimary,
                  ),
                ),
                const SizedBox(height: 6),
                if (tx.customerName != null && tx.customerName!.isNotEmpty)
                  Text('${pack.tr('customerLabel')}: ${tx.customerName}'),
                if (tx.items.isNotEmpty)
                  ...tx.items.map(
                    (it) => Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            '${repo.translateItem(it.itemName, session.uiLocale)} · ${it.quantity} ${it.unit}',
                          ),
                          Text(
                            MandliFormatters.formatInr(it.lineTotalPaise),
                            style: MandliTheme.tabularNumber(fontSize: 14),
                          ),
                        ],
                      ),
                    ),
                  )
                else
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(tx.rawUtterance),
                  ),
                const Divider(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(pack.tr('billTotal'),
                        style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text(
                      amt,
                      style: MandliTheme.tabularNumber(
                        fontSize: 20,
                        color: tx.type == 'credit_sale'
                            ? MandliColors.creditTerracotta
                            : MandliColors.positiveEmerald,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                onPressed: () {
                  final bus = ref.read(audioOutputBusProvider);
                  final voiceLang = repo.voiceLocaleFor(session.uiLocale);
                  bus.speakSmart(
                    '${repo.translateIntent(tx.type, voiceLang)}, $amt',
                    locale: voiceLang,
                    isOnline: session.isOnline,
                    source: SpeechSource.user,
                  );
                },
                icon: const Icon(Icons.volume_up, size: 17),
                label: Text(pack.tr('hearSummary')),
              ),
              OutlinedButton.icon(
                onPressed: () async {
                  await Clipboard.setData(ClipboardData(text: _receiptSummaryText()));
                  if (mounted) {
                    setState(() => _copied = true);
                  }
                },
                icon: Icon(_copied ? Icons.check : Icons.copy, size: 17),
                label: Text(_copied ? pack.tr('copied') : pack.tr('copyReceipt')),
              ),
              ElevatedButton.icon(
                onPressed: () {
                  SharePlus.instance.share(
                    ShareParams(text: _receiptSummaryText()),
                  );
                },
                icon: const Icon(Icons.share, size: 17),
                label: Text(pack.tr('shareWhatsapp')),
              ),
              OutlinedButton.icon(
                onPressed: _printPdf,
                icon: const Icon(Icons.print_outlined, size: 17),
                label: Text(pack.tr('printSavePdf')),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
