import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/audio_output_bus.dart';
import '../../services/voice/intention_controller.dart';

class VoiceDeskScreen extends ConsumerStatefulWidget {
  const VoiceDeskScreen({super.key});

  @override
  ConsumerState<VoiceDeskScreen> createState() => _VoiceDeskScreenState();
}

class _VoiceDeskScreenState extends ConsumerState<VoiceDeskScreen> {
  final TextEditingController _queryCtrl = TextEditingController();
  final List<({String role, String text})> _messages = [];
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(() {
      if (!mounted) return;
      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.voiceDesk(repo: repo, uiLocale: session.uiLocale),
          );
    });
  }

  @override
  void dispose() {
    _queryCtrl.dispose();
    super.dispose();
  }

  Future<void> _ask(String prompt) async {
    final cleaned = prompt.trim();
    if (cleaned.isEmpty || _busy) return;
    final session = ref.read(appSessionProvider);
    final voiceLang = ref.read(languageRepoProvider).voiceLocaleFor(session.uiLocale);

    setState(() {
      _busy = true;
      _messages.add((role: 'user', text: cleaned));
    });

    try {
      final resp = await ref.read(apiClientProvider).interpretVoice(
            utterance: cleaned,
            language: voiceLang,
            outputLanguage: session.uiLocale,
            inputSource: 'manual_entry',
          );
      final reply = resp.speechResponseText.isNotEmpty
          ? resp.speechResponseText
          : resp.confirmationPromptText;
      if (!mounted) return;
      setState(() {
        _messages.add((role: 'assistant', text: reply));
        _busy = false;
      });
      await ref.read(audioOutputBusProvider).speakSmart(
            reply,
            locale: voiceLang,
            isOnline: session.isOnline,
            source: SpeechSource.user,
          );
      if (resp.committedTransaction != null) {
        ref.read(appSessionProvider.notifier).bumpRefresh();
      }
    } catch (e) {
      if (!mounted) return;
      final fallbackErr = voiceLang.startsWith('te')
          ? 'వాయిస్ డెస్క్‌కు కనెక్ట్ కాలేకపోయాము: $e'
          : voiceLang.startsWith('hi')
              ? 'वॉइस डेस्क से संपर्क नहीं हो पाया: $e'
              : 'Could not reach Voice Desk: $e';
      setState(() {
        _messages.add((role: 'assistant', text: fallbackErr));
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);
    final voiceLang = repo.voiceLocaleFor(session.uiLocale);
    final presets = voiceLang.startsWith('te')
        ? const [
            'చివరిగా జరిగిన అమ్మకం ఎంత?',
            'ఎవరు ఎక్కువ బాకీ ఉన్నారు?',
            'ఏ సరుకులు తక్కువగా ఉన్నాయి?',
            'ఈరోజు అమ్మకాల వివరాలు చెప్పు',
          ]
        : voiceLang.startsWith('hi')
            ? const [
                'आखिरी बिक्री कौन सी थी?',
                'सबसे ज्यादा उधार किसका है?',
                'कौन सा सामान कम बचा है?',
                'आज की बिक्री का हिसाब बताओ',
              ]
            : const [
                'What is the last transaction sale that we did?',
                'Who owes me the most?',
                'Which items are low on stock?',
                'Today sales summary',
              ];

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(pack.tr('voiceDeskTitle'), style: Theme.of(context).textTheme.headlineSmall),
                    Text(pack.tr('voiceDeskSubtitle'), style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
              ),
            ],
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          child: Row(
            children: presets.map((q) {
              return Padding(
                padding: const EdgeInsets.only(right: 6),
                child: ActionChip(
                  label: Text(q, style: const TextStyle(fontSize: 12)),
                  backgroundColor: MandliColors.surfaceSubtle,
                  onPressed: () => _ask(q),
                ),
              );
            }).toList(),
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: _messages.length,
            itemBuilder: (ctx, idx) {
              final m = _messages[idx];
              final isUser = m.role == 'user';
              return Align(
                alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
                child: Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.all(12),
                  constraints: const BoxConstraints(maxWidth: 420),
                  decoration: BoxDecoration(
                    color: isUser ? MandliColors.brandPrimary : MandliColors.surfaceCard,
                    borderRadius: BorderRadius.circular(MandliRadii.card),
                    border: isUser ? null : Border.all(color: MandliColors.borderMuted),
                  ),
                  child: Text(
                    m.text,
                    style: TextStyle(color: isUser ? Colors.white : MandliColors.inkPrimary),
                  ),
                ),
              );
            },
          ),
        ),
        Container(
          padding: const EdgeInsets.all(12),
          color: MandliColors.surfaceCard,
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _queryCtrl,
                  decoration: InputDecoration(
                    hintText: voiceLang.startsWith('te')
                        ? 'ఖాతా ప్రశ్న అడగండి లేదా ఎంట్రీ సవరించండి...'
                        : voiceLang.startsWith('hi')
                            ? 'हिसाब पूछें या कोई एंट्री सुधारें...'
                            : 'Ask your shop ledger or revise an entry...',
                  ),
                  onSubmitted: (val) {
                    _queryCtrl.clear();
                    _ask(val);
                  },
                ),
              ),
              const SizedBox(width: 8),
              ElevatedButton(
                onPressed: _busy
                    ? null
                    : () {
                        final t = _queryCtrl.text;
                        _queryCtrl.clear();
                        _ask(t);
                      },
                child: Text(
                  _busy
                      ? '...'
                      : (voiceLang.startsWith('te')
                          ? 'అడగండి'
                          : voiceLang.startsWith('hi')
                              ? 'पूछें'
                              : 'Ask'),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
