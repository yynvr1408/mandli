import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mandli_mobile/core/config/env_config.dart';
import 'package:mandli_mobile/core/i18n/language_pack.dart';
import 'package:mandli_mobile/core/models/mandli_models.dart';
import 'package:mandli_mobile/core/network/api_client.dart';
import 'package:mandli_mobile/core/providers/app_providers.dart';
import 'package:mandli_mobile/main.dart';
import 'package:mandli_mobile/services/update/app_update_service.dart';
import 'package:mandli_mobile/services/voice/audio_output_bus.dart';
import 'package:mandli_mobile/services/voice/intention_controller.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _MockApiClient extends MandliApiClient {
  _MockApiClient()
      : super(
          baseUrlProvider: () => 'http://localhost:8000',
          shopIdProvider: () => 'sandbox-widget',
        );

  @override
  Future<Map<String, dynamic>> getShops([String? overrideShopId]) async => {
        'shops': [
          {'name': 'Sri Lakshmi Kirana & General Store', 'business_type': 'kirana'}
        ],
      };

  @override
  Future<VoiceCapabilities> getVoiceCapabilities() async => const VoiceCapabilities(
        serverOfflineSttAvailable: false,
        cloudSttAvailable: true,
        elevenlabsTtsAvailable: true,
        elevenlabsTeluguTtsAvailable: true,
        offlineDisclosure: '',
        activeVoiceLanguages: ['en-IN', 'hi-IN', 'te-IN'],
      );

  @override
  Future<DailySummary> getDailySummary() async => const DailySummary(
        shopId: 'sandbox-widget',
        date: '2026-11-29',
        totalSalesPaise: 425000,
        cashSalesPaise: 325000,
        creditGivenPaise: 100000,
        totalPurchasesPaise: 80000,
        totalExpensesPaise: 15000,
        cashCollectedPaise: 350000,
        outstandingCreditPaise: 120000,
        bestSellingItems: [],
        lowStockItems: [],
        simulatedCount: 4,
        realCount: 1,
      );

  @override
  Future<List<Transaction>> getTransactions({int limit = 150}) async => const [];

  @override
  Future<PaymentsOverview> getPaymentsOverview({String? language}) async =>
      const PaymentsOverview(
        account: PaymentAccount(
          provider: 'All UPI Apps',
          bankName: 'SBI',
          accountMasked: '4211',
          upiId: 'srilakshmi@ybl',
          soundboxEnabled: true,
          soundboxLanguage: 'en-IN',
        ),
        events: [],
      );

  @override
  Future<List<Map<String, String>>> getVoiceSamples() async => const [
        {
          'language': 'en-IN',
          'label': 'Cash Sale',
          'utterance': 'Sold 2 kg sugar for 96 rupees',
        },
      ];

  @override
  Future<VoicePipelineResponse> interpretVoice({
    required String utterance,
    required String language,
    String? outputLanguage,
    String processingMode = 'automatic',
    String inputSource = 'online_voice',
    String sessionId = 'mobile-default',
  }) async {
    return VoicePipelineResponse(
      operationId: 'op-test-1',
      commandHash: 'hash-test-1',
      status: 'awaiting_confirmation',
      transcript: utterance,
      extracted: ExtractedCommand(
        intent: 'sale',
        language: language,
        item: 'Refined Sugar',
        quantity: 2,
        unit: 'kg',
        unitPricePaise: 4800,
        totalAmountPaise: 9600,
        paymentMethod: 'cash',
        notes: utterance,
        confidence: const ConfidenceBreakdown(
          speechRecognition: 0.98,
          intent: 0.96,
          entityExtraction: 0.95,
          source: 'mock',
        ),
        missingFields: const [],
        requiresConfirmation: true,
        isQuery: false,
        rawUtterance: utterance,
        extractorUsed: 'mock',
      ),
      confirmationPromptText: 'Sale of 2 kg Refined Sugar for ₹96.',
      speechResponseText: 'Sale of 2 kg Refined Sugar for 96 rupees.',
      clarificationNeeded: false,
      clarificationQuestions: const [],
    );
  }

  @override
  Future<TtsSynthResult> synthesizeSpeech(
    String text,
    String language, {
    CancelToken? cancelToken,
  }) async =>
      const TtsSynthResult(
        available: false,
        provider: 'mock',
        notice: 'test stub',
      );

  @override
  Future<void> refreshOfflineCatalog() async {}
}

class _NoOpAudioBackend implements AudioTransportBackend {
  @override
  void dispose() {}

  @override
  Future<void> playBase64Audio(
    String base64Audio,
    String mimeType,
    String cacheKey,
    void Function() onComplete,
  ) async {
    onComplete();
  }

  @override
  Future<void> speakOsTts(
    String spokenText,
    String locale,
    void Function() onComplete,
  ) async {
    onComplete();
  }

  @override
  Future<void> stopAll() async {}
}

class _FakeReleaseFeedClient implements ReleaseFeedClient {
  _FakeReleaseFeedClient({this.releases = const []});

  final List<AppReleaseInfo> releases;
  String? downloadedUrl;

  @override
  Future<List<AppReleaseInfo>> fetchApkReleases() async => releases;

  @override
  Future<void> downloadApk(
    String url,
    String destinationPath,
    void Function(int received, int total) onProgress,
  ) async {
    downloadedUrl = url;
    final f = File(destinationPath);
    await f.create(recursive: true);
    await f.writeAsBytes([1, 2, 3, 4]);
    onProgress(4, 4);
  }
}

class _FakeInstallerBridge implements ApkInstallerBridge {
  _FakeInstallerBridge({this.canInstall = true});

  bool canInstall;
  bool openedSettings = false;
  String? installedPath;

  @override
  Future<bool> canRequestPackageInstalls() async => canInstall;

  @override
  Future<void> openInstallPermissionSettings() async {
    openedSettings = true;
  }

  @override
  Future<void> installApk(String filePath) async {
    installedPath = filePath;
  }
}

void main() {
  test('Loads all 23 Eighth Schedule language packs and maps GPS coordinates', () {
    final packsJson = File('assets/i18n/packs.json').readAsStringSync();
    final domainJson = File('assets/i18n/domain.json').readAsStringSync();
    final repo = LanguageRepository.parseJsonStrings(packsJson, domainJson);

    expect(repo.packs.length, 23);
    expect(repo.voiceLocaleFor('ur-IN'), 'hi-IN');
    expect(repo.voiceLocaleFor('te-IN'), 'te-IN');
    expect(repo.translateIntent('credit_sale', 'te-IN'), contains('బాకీ'));

    // Warangal (Telangana) -> te-IN; Hubli (Karnataka) -> kn-IN; Chennai -> ta-IN
    final wgl = repo.mapCoordinatesToLanguage(17.9689, 79.5941);
    expect(wgl.locale, 'te-IN');
    final hubli = repo.mapCoordinatesToLanguage(15.3647, 75.1240);
    expect(hubli.locale, 'kn-IN');
    final chn = repo.mapCoordinatesToLanguage(13.0827, 80.2707);
    expect(chn.locale, 'ta-IN');

    // Verify VoicePipelineResponse decodes live FastAPI field schema cleanly
    final liveWire = VoicePipelineResponse.fromJson({
      'state': 'query_answered',
      'language': 'en-IN',
      'command': {
        'intent': 'query_last_transaction',
        'language': 'en-IN',
        'is_query': true,
        'requires_confirmation': false,
        'raw_utterance': 'What is the last transaction sale that we did?',
      },
      'readback_text': 'Your last sale was ₹9,200.',
      'response_text': 'Your last sale was ₹9,200.',
    });
    expect(liveWire.status, 'query_answered');
    expect(liveWire.extracted.intent, 'query_last_transaction');
    expect(liveWire.extracted.isQuery, isTrue);
    expect(liveWire.speechResponseText, 'Your last sale was ₹9,200.');
  });

  testWidgets('MandliApp renders home KPIs and transitions to Voice Counter', (tester) async {
    SharedPreferences.setMockInitialValues({'mandli_auto_voice_guide': false});
    final prefs = await SharedPreferences.getInstance();
    final packsJson = File('assets/i18n/packs.json').readAsStringSync();
    final domainJson = File('assets/i18n/domain.json').readAsStringSync();
    final repo = LanguageRepository.parseJsonStrings(packsJson, domainJson);
    final mockApi = _MockApiClient();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appBootstrapProvider.overrideWithValue(
            AppBootstrap(prefs: prefs, languageRepo: repo),
          ),
          apiClientProvider.overrideWithValue(mockApi),
          releaseFeedClientProvider.overrideWithValue(_FakeReleaseFeedClient()),
          audioOutputBusProvider.overrideWithValue(
            AudioOutputBus(api: mockApi, backend: _NoOpAudioBackend()),
          ),
        ],
        child: const MandliApp(),
      ),
    );

    await tester.pumpAndSettle();
    expect(find.text('Mandli'), findsOneWidget);
    expect(find.text('₹4,250'), findsOneWidget);
    expect(find.text('₹1,200'), findsOneWidget);

    // Navigate to Voice Counter tab
    await tester.tap(find.text('Voice Counter'));
    await tester.pumpAndSettle();
    expect(find.text('Counter Voice Ready'), findsOneWidget);

    // Enter manual test phrase offline
    await tester.enterText(find.byType(TextField), 'Sold 2 kg sugar for 96 rupees');
    await tester.tap(find.text('Go'));
    await tester.pumpAndSettle();
    expect(find.text('₹96'), findsOneWidget);
  });

  test('IntentionBuilders cover all secondary screens across EN, HI, and TE', () {
    final packsJson = File('assets/i18n/packs.json').readAsStringSync();
    final domainJson = File('assets/i18n/domain.json').readAsStringSync();
    final repo = LanguageRepository.parseJsonStrings(packsJson, domainJson);
    const summary = DailySummary(
      shopId: 'shop-1',
      date: '2026-11-29',
      totalSalesPaise: 920000,
      cashSalesPaise: 620000,
      creditGivenPaise: 300000,
      totalPurchasesPaise: 100000,
      totalExpensesPaise: 50000,
      cashCollectedPaise: 700000,
      outstandingCreditPaise: 300000,
      bestSellingItems: [],
      lowStockItems: [],
      simulatedCount: 0,
      realCount: 3,
    );

    for (final locale in ['en-IN', 'hi-IN', 'te-IN']) {
      final desk = IntentionBuilders.voiceDesk(repo: repo, uiLocale: locale);
      final upi = IntentionBuilders.upiAlerts(repo: repo, uiLocale: locale, events: const []);
      final stock = IntentionBuilders.stock(repo: repo, uiLocale: locale, items: const []);
      final cust = IntentionBuilders.customers(repo: repo, uiLocale: locale, customers: const []);
      final group = IntentionBuilders.groupBuy(
        repo: repo,
        uiLocale: locale,
        overview: const GroupBuyingOverview(
          shopId: 'shop-1',
          simulatedShopsCount: 3,
          simulatedWholesalersCount: 2,
          disclaimer: '',
          quotes: [],
          opportunities: [],
        ),
      );
      final repOk = IntentionBuilders.reports(
        repo: repo,
        uiLocale: locale,
        summary: summary,
        isReconciled: true,
      );
      final repDiff = IntentionBuilders.reports(
        repo: repo,
        uiLocale: locale,
        summary: summary,
        isReconciled: false,
      );
      final set = IntentionBuilders.settings(
        repo: repo,
        uiLocale: locale,
        shopName: 'Sri Lakshmi Kirana',
      );

      for (final p in [desk, upi, stock, cust, group, repOk, repDiff, set]) {
        expect(p.spokenText.trim().isNotEmpty, isTrue);
        expect(p.intentionLabel.trim().isNotEmpty, isTrue);
      }
      expect(repOk.signature != repDiff.signature, isTrue);
    }
  });

  test('EnvConfig heals retired Render URL and preserves valid hosts', () {
    expect(EnvConfig.normalizeBaseUrl(''), 'https://mandli.onrender.com');
    expect(
      EnvConfig.normalizeBaseUrl('https://mandli-api.onrender.com/'),
      'https://mandli.onrender.com',
    );
    expect(
      EnvConfig.normalizeBaseUrl('http://10.0.2.2:8000/'),
      'http://10.0.2.2:8000',
    );
  });

  test('AppVersion and GitHub Release parsing compare builds cleanly', () {
    expect(
      AppReleaseInfo.fromGitHubJson({
        'tag_name': 'mobile-latest',
        'assets': [
          {'name': 'mandli-mobile-latest.apk', 'browser_download_url': 'https://example.com/a.apk'}
        ],
      }),
      isNull,
    );

    final rel = AppReleaseInfo.fromGitHubJson({
      'tag_name': 'mobile-v1.0.2-build.15',
      'name': 'Mandli Android v1.0.2 (Build 15)',
      'body': 'In-app update support',
      'assets': [
        {
          'name': 'mandli-mobile-v1.0.2-build.15.apk',
          'browser_download_url': 'https://github.com/yynvr1408/mandli/releases/download/mobile-v1.0.2-build.15/mandli-mobile-v1.0.2-build.15.apk',
          'size': 24000000,
        }
      ],
    });
    expect(rel, isNotNull);
    expect(rel!.version.displayLabel, '1.0.2 (15)');

    final installed = AppVersion.parse('1.0.1', buildFallback: '14')!;
    expect(rel.version.isNewerThan(installed), isTrue);
    expect(installed.isNewerThan(rel.version), isFalse);
  });

  test('AppUpdateNotifier checks GitHub releases, downloads APK, handles permission, and installs', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    addTearDown(() => debugDefaultTargetPlatformOverride = null);

    PackageInfo.setMockInitialValues(
      appName: 'Mandli',
      packageName: 'com.mandli.businessos',
      version: '1.0.1',
      buildNumber: '10',
      buildSignature: '',
    );
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final packsJson = File('assets/i18n/packs.json').readAsStringSync();
    final domainJson = File('assets/i18n/domain.json').readAsStringSync();
    final repo = LanguageRepository.parseJsonStrings(packsJson, domainJson);
    final tempRoot = Directory.systemTemp.createTempSync('mandli_update_test_');

    final fakeRel = AppReleaseInfo.fromGitHubJson({
      'tag_name': 'mobile-v1.0.2-build.18',
      'name': 'Mandli Android v1.0.2 (Build 18)',
      'body': 'Release notes',
      'assets': [
        {
          'name': 'mandli-mobile-v1.0.2-build.18.apk',
          'browser_download_url': 'https://example.com/mandli-v1.0.2-b18.apk',
          'size': 4,
        }
      ],
    })!;
    final fakeFeed = _FakeReleaseFeedClient(releases: [fakeRel]);
    final fakeBridge = _FakeInstallerBridge(canInstall: false);

    final container = ProviderContainer(
      overrides: [
        appBootstrapProvider.overrideWithValue(AppBootstrap(prefs: prefs, languageRepo: repo)),
        releaseFeedClientProvider.overrideWithValue(fakeFeed),
        apkInstallerBridgeProvider.overrideWithValue(fakeBridge),
        updateTempDirProvider.overrideWithValue(() async => tempRoot),
      ],
    );
    addTearDown(() async {
      container.dispose();
      if (tempRoot.existsSync()) tempRoot.deleteSync(recursive: true);
    });

    final notifier = container.read(appUpdateProvider.notifier);
    await notifier.checkForUpdates();
    expect(container.read(appUpdateProvider).phase, UpdatePhase.available);

    await notifier.downloadAndInstall();
    expect(fakeFeed.downloadedUrl, 'https://example.com/mandli-v1.0.2-b18.apk');
    expect(container.read(appUpdateProvider).phase, UpdatePhase.needsPermission);

    fakeBridge.canInstall = true;
    await notifier.installDownloadedApk();
    expect(fakeBridge.installedPath, isNotNull);
    expect(File(fakeBridge.installedPath!).existsSync(), isTrue);
  });

  testWidgets('MandliShell phone layout renders compact Counter tab without overflow', (tester) async {
    tester.view.physicalSize = const Size(360, 780);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    SharedPreferences.setMockInitialValues({'mandli_auto_voice_guide': false});
    final prefs = await SharedPreferences.getInstance();
    final packsJson = File('assets/i18n/packs.json').readAsStringSync();
    final domainJson = File('assets/i18n/domain.json').readAsStringSync();
    final repo = LanguageRepository.parseJsonStrings(packsJson, domainJson);
    final mockApi = _MockApiClient();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appBootstrapProvider.overrideWithValue(
            AppBootstrap(prefs: prefs, languageRepo: repo),
          ),
          apiClientProvider.overrideWithValue(mockApi),
          releaseFeedClientProvider.overrideWithValue(_FakeReleaseFeedClient()),
          audioOutputBusProvider.overrideWithValue(
            AudioOutputBus(api: mockApi, backend: _NoOpAudioBackend()),
          ),
        ],
        child: const MandliApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.text('Counter'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
