import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/models/mandli_models.dart';
import '../../core/providers/app_providers.dart';
import '../../core/storage/local_db.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/voice/audio_capture_vad.dart';
import '../../services/voice/audio_output_bus.dart';
import '../../services/voice/intention_controller.dart';
import '../../services/voice/offline_parser.dart';
import '../shared/mandli_widgets.dart';

class VoiceCounterScreen extends ConsumerStatefulWidget {
  const VoiceCounterScreen({super.key});

  @override
  ConsumerState<VoiceCounterScreen> createState() => _VoiceCounterScreenState();
}

class _VoiceCounterScreenState extends ConsumerState<VoiceCounterScreen> {
  static const Uuid _uuid = Uuid();

  final TextEditingController _manualInputCtrl = TextEditingController();
  final TextEditingController _editCustomerCtrl = TextEditingController();
  final TextEditingController _editItemCtrl = TextEditingController();
  final TextEditingController _editQtyCtrl = TextEditingController();
  final TextEditingController _editUnitCtrl = TextEditingController();
  final TextEditingController _editAmountCtrl = TextEditingController();
  final TextEditingController _editNotesCtrl = TextEditingController();

  CloudRecordingController? _activeRec;
  bool _handsFreeActive = false;
  bool _lastInputWasMic = false;
  bool _isListening = false;
  bool _isProcessing = false;
  bool _isEditing = false;
  int _idleCycles = 0;

  String _loc(String voiceLang, {required String en, required String hi, required String te}) {
    if (voiceLang.startsWith('te')) return te;
    if (voiceLang.startsWith('hi')) return hi;
    return en;
  }

  String _transcript = '';
  String _statusBanner = '';
  VoicePipelineResponse? _pipeline;
  ExtractedCommand? _editedCmd;
  Transaction? _savedTx;

  List<Map<String, String>> _samples = const [
    {'language': 'en-IN', 'label': 'Cash Sale', 'utterance': 'Sold 2 kg sugar for 96 rupees'},
    {'language': 'hi-IN', 'label': 'Hindi Udhaar', 'utterance': 'रमेश को 300 रुपये का उधार दिया'},
    {'language': 'te-IN', 'label': 'Telugu Sale', 'utterance': 'సోనా మసూరి బియ్యం 5 కిలోలు 325 రూపాయలకు అమ్మాను'},
  ];

  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      final session = ref.read(appSessionProvider);
      final repo = ref.read(languageRepoProvider);
      ref.read(appSessionProvider.notifier).publishIntention(
            IntentionBuilders.counter(repo: repo, uiLocale: session.uiLocale),
          );
      try {
        final s = await ref.read(apiClientProvider).getVoiceSamples();
        if (mounted && s.isNotEmpty) setState(() => _samples = s);
      } catch (_) {}
    });
  }

  @override
  void dispose() {
    _handsFreeActive = false;
    unawaited(_activeRec?.cancel());
    _manualInputCtrl.dispose();
    _editCustomerCtrl.dispose();
    _editItemCtrl.dispose();
    _editQtyCtrl.dispose();
    _editUnitCtrl.dispose();
    _editAmountCtrl.dispose();
    _editNotesCtrl.dispose();
    super.dispose();
  }

  int get _pipelineStep {
    if (_savedTx != null) return 4;
    if (_editedCmd != null) return _isEditing ? 3 : 2;
    return 1;
  }

  String _localizedCloseAnnouncement(String voiceLang) {
    if (voiceLang.startsWith('te')) return 'వాయిస్ కౌంటర్ ఆపబడింది.';
    if (voiceLang.startsWith('hi')) return 'वॉइस काउंटर बंद कर दिया गया है।';
    return 'Hands-free voice counter closed.';
  }

  Future<void> _closeHandsFreeCounter({bool announce = false}) async {
    _handsFreeActive = false;
    _idleCycles = 0;
    await _activeRec?.cancel();
    _activeRec = null;
    if (!mounted) return;
    final session = ref.read(appSessionProvider);
    final voiceLang = ref.read(languageRepoProvider).voiceLocaleFor(session.uiLocale);
    setState(() {
      _isListening = false;
      _statusBanner = _loc(
        voiceLang,
        en: 'Voice counter paused.',
        hi: 'वॉइस काउंटर रुक गया है।',
        te: 'వాయిస్ కౌంటర్ ఆపబడింది.',
      );
    });
    final bus = ref.read(audioOutputBusProvider);
    bus.stop();
    if (announce) {
      await bus.speakSmart(
        _localizedCloseAnnouncement(voiceLang),
        locale: voiceLang,
        isOnline: session.isOnline,
        source: SpeechSource.user,
      );
    }
  }

  void _syncEditControllers(ExtractedCommand cmd) {
    _editCustomerCtrl.text = cmd.customer ?? '';
    _editItemCtrl.text = cmd.item ?? '';
    _editQtyCtrl.text = cmd.quantity?.toString() ?? '';
    _editUnitCtrl.text = cmd.unit ?? '';
    _editAmountCtrl.text = cmd.totalAmountPaise != null
        ? (cmd.totalAmountPaise! / 100.0).toStringAsFixed(cmd.totalAmountPaise! % 100 == 0 ? 0 : 2)
        : '';
    _editNotesCtrl.text = cmd.notes ?? '';
  }

  Future<void> _startMicSession() async {
    final session = ref.read(appSessionProvider);
    final voiceLang = ref.read(languageRepoProvider).voiceLocaleFor(session.uiLocale);
    final bus = ref.read(audioOutputBusProvider);
    bus.preemptAutoVoice();

    setState(() {
      _handsFreeActive = true;
      _statusBanner = '';
      _savedTx = null;
    });

    await _listenOnce(voiceLang);
  }

  Future<void> _listenOnce(String voiceLang) async {
    if (!mounted || !_handsFreeActive) return;
    final vad = ref.read(audioCaptureVadProvider);

    final rec = await vad.startRecording(
      language: voiceLang,
      onListeningChange: (listening) {
        if (mounted) setState(() => _isListening = listening);
      },
      onProcessingStart: () {
        if (mounted) setState(() => _isProcessing = true);
      },
      onTranscript: (text) async {
        _idleCycles = 0;
        await _handleUtterance(text, fromMic: true);
      },
      onNoSpeech: () {
        if (!mounted) return;
        _idleCycles += 1;
        setState(() {
          _isProcessing = false;
          _statusBanner = _loc(
            voiceLang,
            en: 'No speech detected.',
            hi: 'कोई आवाज़ नहीं सुनी।',
            te: 'మాట వినిపించలేదు.',
          );
        });
        if (_handsFreeActive && _idleCycles < 5) {
          Future<void>.delayed(
            const Duration(milliseconds: 350),
            () => _listenOnce(voiceLang),
          );
        } else if (_idleCycles >= 5) {
          unawaited(_closeHandsFreeCounter(announce: false));
        }
      },
      onError: (msg) {
        if (!mounted) return;
        setState(() {
          _isProcessing = false;
          _isListening = false;
          _handsFreeActive = false;
          _statusBanner = msg;
        });
      },
    );

    _activeRec = rec;
  }

  Future<void> _handleUtterance(String utterance, {required bool fromMic}) async {
    final cleaned = utterance.trim();
    if (cleaned.isEmpty) {
      if (mounted) setState(() => _isProcessing = false);
      return;
    }

    if (OfflineCommandParser.isCloseVoiceCommand(cleaned)) {
      if (mounted) setState(() => _isProcessing = false);
      await _closeHandsFreeCounter(announce: true);
      return;
    }

    _lastInputWasMic = fromMic;
    final session = ref.read(appSessionProvider);
    final repo = ref.read(languageRepoProvider);
    final voiceLang = repo.voiceLocaleFor(session.uiLocale);

    setState(() {
      _transcript = cleaned;
      _isProcessing = true;
      _savedTx = null;
      _isEditing = false;
      _statusBanner = '';
    });

    VoicePipelineResponse resp;
    try {
      if (!session.isOnline) {
        throw Exception('Offline mode');
      }
      resp = await ref.read(apiClientProvider).interpretVoice(
            utterance: cleaned,
            language: voiceLang,
            outputLanguage: session.uiLocale,
            inputSource: fromMic ? 'online_voice' : 'manual_entry',
          );
    } catch (_) {
      final catalog = await LocalDatabase.instance.loadCatalog(session.shopId);
      final parsed = OfflineCommandParser.parse(cleaned, voiceLang, catalog: catalog);
      final amtStr = MandliFormatters.formatInr(parsed.totalAmountPaise ?? 0);
      final speakBack = voiceLang.startsWith('hi')
          ? 'ऑफ़लाइन एंट्री: ${parsed.customer != null ? "${parsed.customer} के लिए " : ""}$amtStr। सेव करें?'
          : voiceLang.startsWith('te')
              ? 'ఆఫ్లైన్ నమోదు: ${parsed.customer != null ? "${parsed.customer} పేరుతో " : ""}$amtStr. సేవ్ చేయాలా?'
              : 'Offline entry parsed: ${repo.translateIntent(parsed.intent, voiceLang)}, $amtStr. Confirm to queue for sync.';
      resp = VoicePipelineResponse(
        operationId: _uuid.v4(),
        commandHash: 'offline-${DateTime.now().millisecondsSinceEpoch}',
        status: 'offline_draft',
        transcript: cleaned,
        extracted: parsed,
        confirmationPromptText: speakBack,
        speechResponseText: speakBack,
        clarificationNeeded: parsed.missingFields.isNotEmpty,
        clarificationQuestions: const [],
      );
    }

    if (!mounted) return;
    if (resp.status == 'committed') {
      final doneMsg = resp.speechResponseText.isNotEmpty
          ? resp.speechResponseText
          : _loc(
              voiceLang,
              en: 'Saved to shop ledger.',
              hi: 'खाते में सेव हो गया।',
              te: 'ఖాతాలో సేవ్ అయింది.',
            );
      setState(() {
        _pipeline = resp;
        _editedCmd = null;
        _savedTx = resp.committedTransaction;
        _isProcessing = false;
        _statusBanner = doneMsg;
      });
      ref.read(appSessionProvider.notifier).bumpRefresh();
    } else if (resp.status == 'cancelled') {
      final cancelMsg = resp.speechResponseText.isNotEmpty
          ? resp.speechResponseText
          : _loc(
              voiceLang,
              en: 'Cancelled.',
              hi: 'रद्द किया गया।',
              te: 'రద్దు చేయబడింది.',
            );
      setState(() {
        _pipeline = resp;
        _editedCmd = null;
        _savedTx = null;
        _isProcessing = false;
        _statusBanner = cancelMsg;
      });
    } else if (resp.extracted.isQuery || resp.status == 'query_answered') {
      final answer = resp.speechResponseText.isNotEmpty
          ? resp.speechResponseText
          : (resp.confirmationPromptText.isNotEmpty
              ? resp.confirmationPromptText
              : _loc(voiceLang, en: 'Answered.', hi: 'उत्तर तैयार है।', te: 'సమాధానం సిద్ధంగా ఉంది.'));
      setState(() {
        _pipeline = resp;
        _editedCmd = null;
        _isProcessing = false;
        _statusBanner = answer;
      });
    } else {
      _syncEditControllers(resp.extracted);
      setState(() {
        _pipeline = resp;
        _editedCmd = resp.extracted;
        _isProcessing = false;
      });
    }

    final bus = ref.read(audioOutputBusProvider);
    await bus.speakSmart(
      resp.speechResponseText.isNotEmpty
          ? resp.speechResponseText
          : resp.confirmationPromptText,
      locale: voiceLang,
      isOnline: session.isOnline,
      source: SpeechSource.user,
      onEnd: () {
        if (mounted && _handsFreeActive && fromMic) {
          Future<void>.delayed(
            const Duration(milliseconds: 320),
            () => _listenOnce(voiceLang),
          );
        }
      },
    );
  }

  Future<void> _confirmSave() async {
    final pipe = _pipeline;
    final edited = _editedCmd;
    if (pipe == null || edited == null) return;

    final session = ref.read(appSessionProvider);
    final voiceLang = ref.read(languageRepoProvider).voiceLocaleFor(session.uiLocale);
    void rearmHandsFreeIfActive() {
      if (mounted && _handsFreeActive && _lastInputWasMic) {
        Future<void>.delayed(
          const Duration(milliseconds: 320),
          () => _listenOnce(voiceLang),
        );
      }
    }

    setState(() => _isProcessing = true);

    try {
      if (session.isOnline && pipe.status != 'offline_draft') {
        final confirmed = await ref.read(apiClientProvider).confirmVoice(
              operationId: pipe.operationId.isNotEmpty ? pipe.operationId : _uuid.v4(),
              commandHash: pipe.commandHash,
              decision: 'confirm',
              editedCommand: edited,
            );
        if (!mounted) return;
        final savedSpeech = confirmed.speechResponseText.isNotEmpty
            ? confirmed.speechResponseText
            : _loc(
                voiceLang,
                en: 'Saved to shop ledger.',
                hi: 'खाते में सेव हो गया।',
                te: 'ఖాతాలో సేవ్ అయింది.',
              );
        setState(() {
          _pipeline = confirmed;
          _savedTx = confirmed.committedTransaction;
          _isProcessing = false;
          _statusBanner = savedSpeech;
        });
        ref.read(appSessionProvider.notifier).bumpRefresh();
        await ref.read(audioOutputBusProvider).speakSmart(
              savedSpeech,
              locale: voiceLang,
              isOnline: true,
              source: SpeechSource.user,
              onEnd: rearmHandsFreeIfActive,
            );
        return;
      }
      throw Exception('Queue offline');
    } catch (_) {
      final opId = pipe.operationId.isNotEmpty ? pipe.operationId : _uuid.v4();
      await LocalDatabase.instance.enqueueOperation(
        OfflineQueuedOperation(
          operationId: opId,
          shopId: session.shopId,
          deviceId: 'flutter-mobile',
          clientEventTime: DateTime.now().toUtc().toIso8601String(),
          type: edited.intent,
          customerName: edited.customer,
          totalAmountPaise: edited.totalAmountPaise ?? 0,
          paymentMethod: edited.paymentMethod,
          rawUtterance: edited.rawUtterance,
          language: voiceLang,
          sourceMode: 'voice',
          notes: edited.notes,
          items: [
            if (edited.item != null && edited.item!.isNotEmpty)
              {
                'item_name': edited.item!,
                'quantity': (edited.quantity ?? 1).toString(),
                'unit': edited.unit ?? 'pcs',
                'unit_price_paise': edited.unitPricePaise ?? edited.totalAmountPaise ?? 0,
              },
          ],
        ),
      );
      await ref.read(appSessionProvider.notifier).refreshPendingCount();
      if (!mounted) return;
      final offlineSavedMsg = _loc(
        voiceLang,
        en: 'Saved offline — queued for automatic sync.',
        hi: 'ऑफ़लाइन सेव हो गया — इंटरनेट आते ही सिंक होगा।',
        te: 'ఆఫ్లైన్‌లో సేవ్ అయింది — నెట్ వచ్చిన వెంటనే సింక్ అవుతుంది.',
      );
      setState(() {
        _isProcessing = false;
        _statusBanner = offlineSavedMsg;
        _savedTx = Transaction(
          id: opId,
          operationId: opId,
          shopId: session.shopId,
          customerName: edited.customer,
          type: edited.intent,
          totalAmountPaise: edited.totalAmountPaise ?? 0,
          paymentMethod: edited.paymentMethod,
          status: 'queued_offline',
          rawUtterance: edited.rawUtterance,
          language: voiceLang,
          sourceMode: 'voice',
          notes: edited.notes,
          isSimulated: false,
          createdAt: DateTime.now().toIso8601String(),
          deviceId: 'flutter-mobile',
          items: const [],
          revisions: const [],
        );
      });
      await ref.read(audioOutputBusProvider).speakSmart(
            offlineSavedMsg,
            locale: voiceLang,
            isOnline: session.isOnline,
            source: SpeechSource.user,
            onEnd: rearmHandsFreeIfActive,
          );
    }
  }

  void _applyInlineEdits() {
    final base = _editedCmd;
    if (base == null) return;
    final parsedRupees = double.tryParse(_editAmountCtrl.text.trim());
    final parsedQty = double.tryParse(_editQtyCtrl.text.trim());
    setState(() {
      _editedCmd = base.copyWith(
        customer: _editCustomerCtrl.text.trim().isEmpty ? null : _editCustomerCtrl.text.trim(),
        item: _editItemCtrl.text.trim().isEmpty ? null : _editItemCtrl.text.trim(),
        quantity: parsedQty,
        unit: _editUnitCtrl.text.trim().isEmpty ? null : _editUnitCtrl.text.trim(),
        totalAmountPaise: parsedRupees != null ? (parsedRupees * 100).round() : base.totalAmountPaise,
        notes: _editNotesCtrl.text.trim().isEmpty ? null : _editNotesCtrl.text.trim(),
      );
      _isEditing = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);
    final voiceLang = repo.voiceLocaleFor(session.uiLocale);
    final step = _pipelineStep;

    String activePillText() {
      if (_handsFreeActive || _isListening) {
        if (voiceLang.startsWith('te')) {
          return "హ్యాండ్స్-ఫ్రీ ఆన్ · ఆపడానికి 'క్లోజ్' చెప్పండి";
        }
        if (voiceLang.startsWith('hi')) {
          return "हैंड्स-फ़्री चालू · रोकने के लिए 'बंद करो' कहें";
        }
        return "Hands-Free Active · Say 'Close' to stop";
      }
      return _loc(
        voiceLang,
        en: 'Counter Voice Ready',
        hi: 'वॉइस काउंटर तैयार',
        te: 'వాయిస్ కౌంటర్ సిద్ధం',
      );
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        // 4-Step Pipeline Indicator
        Card(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            child: Row(
              children: [
                _StepSegment(label: pack.tr('stepSpeak'), active: step >= 1, done: step > 1),
                const SizedBox(width: 6),
                _StepSegment(label: pack.tr('stepReadBack'), active: step >= 2, done: step > 2),
                const SizedBox(width: 6),
                _StepSegment(label: pack.tr('stepConfirm'), active: step >= 3, done: step > 3),
                const SizedBox(width: 6),
                _StepSegment(label: pack.tr('stepSaved'), active: step == 4, done: step == 4),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        // Spruce `#08291E` Mic Console
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: MandliColors.spruceConsole,
            borderRadius: BorderRadius.circular(MandliRadii.card),
          ),
          child: Column(
            children: [
              StatusChipBadge(
                label: activePillText(),
                background: (_handsFreeActive || _isListening)
                    ? MandliColors.positiveEmerald
                    : Colors.white.withValues(alpha: 0.12),
                foreground: Colors.white,
                icon: (_handsFreeActive || _isListening) ? Icons.hearing : Icons.mic_none,
              ),
              const SizedBox(height: 14),
              Text(
                _isListening
                    ? pack.tr('listening')
                    : _isProcessing
                        ? pack.tr('thinking')
                        : pack.tr('tapAndSpeak'),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  ElevatedButton.icon(
                    onPressed: _isProcessing
                        ? null
                        : (_isListening
                            ? () => _activeRec?.stop()
                            : _startMicSession),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: _isListening
                          ? MandliColors.creditTerracotta
                          : MandliColors.positiveEmerald,
                      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
                    ),
                    icon: Icon(_isListening ? Icons.stop_rounded : Icons.mic_rounded, size: 22),
                    label: Text(
                      _isListening
                          ? _loc(
                              voiceLang,
                              en: 'Send Voice Now',
                              hi: 'अभी भेजें',
                              te: 'ఇప్పుడు పంపండి',
                            )
                          : pack.tr('speakNow'),
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                    ),
                  ),
                  if (_isListening || _handsFreeActive) ...[
                    const SizedBox(width: 10),
                    OutlinedButton.icon(
                      key: const Key('close-voice-control'),
                      onPressed: () => _closeHandsFreeCounter(announce: false),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: Colors.white,
                        side: BorderSide(color: Colors.white.withValues(alpha: 0.35)),
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                      ),
                      icon: const Icon(Icons.close, size: 18),
                      label: Text(
                        voiceLang.startsWith('te')
                            ? '${pack.tr('close')} · ఆపు'
                            : voiceLang.startsWith('hi')
                                ? '${pack.tr('close')} · बंद'
                                : '${pack.tr('close')} Voice',
                      ),
                    ),
                  ],
                ],
              ),
              if (_transcript.isNotEmpty) ...[
                const SizedBox(height: 12),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(MandliRadii.control),
                  ),
                  child: Text(
                    '"$_transcript"',
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white, fontSize: 13),
                  ),
                ),
              ],
            ],
          ),
        ),

        if (_statusBanner.isNotEmpty) ...[
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: MandliColors.emeraldTint,
              borderRadius: BorderRadius.circular(MandliRadii.control),
            ),
            child: Text(
              _statusBanner,
              style: const TextStyle(
                color: MandliColors.brandPrimary,
                fontWeight: FontWeight.w600,
                fontSize: 13,
              ),
            ),
          ),
        ],

        // Confirmation / Understanding Card
        if (_editedCmd != null && _savedTx == null) ...[
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      StatusChipBadge(
                        label: repo.translateIntent(_editedCmd!.intent, session.uiLocale),
                        background: _editedCmd!.intent == 'credit_sale'
                            ? MandliColors.creditTint
                            : MandliColors.emeraldTint,
                        foreground: _editedCmd!.intent == 'credit_sale'
                            ? MandliColors.creditTerracotta
                            : MandliColors.positiveEmerald,
                      ),
                      Text(
                        MandliFormatters.formatInr(_editedCmd!.totalAmountPaise ?? 0),
                        style: MandliTheme.tabularNumber(fontSize: 22),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  if (!_isEditing) ...[
                    if (_editedCmd!.customer != null)
                      Text('${pack.tr('customerLabel')}: ${_editedCmd!.customer}'),
                    if (_editedCmd!.item != null)
                      Text(
                        '${pack.tr('productLabel')}: ${repo.translateItem(_editedCmd!.item!, session.uiLocale)} (${_editedCmd!.quantity ?? ''} ${_editedCmd!.unit ?? ''})',
                      ),
                    if (_pipeline?.confirmationPromptText.isNotEmpty == true) ...[
                      const SizedBox(height: 6),
                      Text(
                        _pipeline!.confirmationPromptText,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ] else ...[
                    TextField(
                      controller: _editCustomerCtrl,
                      decoration: InputDecoration(labelText: pack.tr('customerLabel')),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _editItemCtrl,
                      decoration: InputDecoration(labelText: pack.tr('productLabel')),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _editQtyCtrl,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(labelText: pack.tr('qtyUnitLabel')),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: TextField(
                            controller: _editAmountCtrl,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(labelText: pack.tr('amountLabel')),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    ElevatedButton(
                      onPressed: _applyInlineEdits,
                      child: Text(pack.tr('doneEditing')),
                    ),
                  ],
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      ElevatedButton.icon(
                        onPressed: _isProcessing ? null : _confirmSave,
                        icon: const Icon(Icons.check_circle_outline, size: 18),
                        label: Text(pack.tr('confirmEntry')),
                      ),
                      OutlinedButton.icon(
                        onPressed: () {
                          final txt = _pipeline?.speechResponseText ?? '';
                          ref.read(audioOutputBusProvider).speakSmart(
                                txt,
                                locale: voiceLang,
                                isOnline: session.isOnline,
                                source: SpeechSource.user,
                              );
                        },
                        icon: const Icon(Icons.volume_up_outlined, size: 18),
                        label: Text(pack.tr('readAloud')),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => setState(() => _isEditing = !_isEditing),
                        icon: const Icon(Icons.edit_outlined, size: 18),
                        label: Text(_isEditing ? pack.tr('doneEditing') : pack.tr('editFields')),
                      ),
                      TextButton(
                        onPressed: () => setState(() {
                          _pipeline = null;
                          _editedCmd = null;
                        }),
                        child: Text(pack.tr('cancel')),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],

        // Saved Transaction Receipt Strip
        if (_savedTx != null) ...[
          const SizedBox(height: 12),
          Card(
            color: MandliColors.emeraldTint,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  const Icon(Icons.check_circle, color: MandliColors.positiveEmerald),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${pack.tr('savedStatus')}: ${repo.translateIntent(_savedTx!.type, session.uiLocale)}',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        Text(
                          MandliFormatters.formatInr(_savedTx!.totalAmountPaise),
                          style: MandliTheme.tabularNumber(
                            fontSize: 18,
                            color: MandliColors.positiveEmerald,
                          ),
                        ),
                      ],
                    ),
                  ),
                  ElevatedButton(
                    onPressed: () => CustomerReceiptDialog.show(context, _savedTx!),
                    child: Text(pack.tr('openReceipt')),
                  ),
                ],
              ),
            ),
          ),
        ],

        const SizedBox(height: 14),
        // Manual Type Fallback + Quick Sample Utterances
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _manualInputCtrl,
                        decoration: InputDecoration(
                          hintText: 'Type or test a shop entry (e.g. "Sold 2 kg sugar for 96 rupees")',
                        ),
                        onSubmitted: (val) {
                          _manualInputCtrl.clear();
                          _handleUtterance(val, fromMic: false);
                        },
                      ),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton(
                      onPressed: () {
                        final txt = _manualInputCtrl.text;
                        _manualInputCtrl.clear();
                        _handleUtterance(txt, fromMic: false);
                      },
                      child: Text(
                        _loc(voiceLang, en: 'Go', hi: 'दर्ज करें', te: 'నమోదు'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: _samples.map((s) {
                    return ActionChip(
                      label: Text('${s['label']}: ${s['utterance']}', style: const TextStyle(fontSize: 11)),
                      backgroundColor: MandliColors.surfaceSubtle,
                      onPressed: () => _handleUtterance(s['utterance'] ?? '', fromMic: false),
                    );
                  }).toList(),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _StepSegment extends StatelessWidget {
  const _StepSegment({
    required this.label,
    required this.active,
    required this.done,
  });

  final String label;
  final bool active;
  final bool done;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
        decoration: BoxDecoration(
          color: done
              ? MandliColors.positiveEmerald
              : active
                  ? MandliColors.brandPrimary
                  : MandliColors.surfaceSubtle,
          borderRadius: BorderRadius.circular(6),
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w600,
            color: (active || done) ? Colors.white : MandliColors.inkSecondary,
          ),
        ),
      ),
    );
  }
}
