import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../services/voice/audio_capture_vad.dart';
import '../../services/voice/audio_output_bus.dart';
import '../../services/voice/intention_controller.dart';
import '../config/env_config.dart';
import '../i18n/language_pack.dart';
import '../models/mandli_models.dart';
import '../network/api_client.dart';
import '../storage/local_db.dart';

class AppBootstrap {
  const AppBootstrap({
    required this.prefs,
    required this.languageRepo,
  });

  final SharedPreferences prefs;
  final LanguageRepository languageRepo;
}

final appBootstrapProvider = Provider<AppBootstrap>((ref) {
  throw UnimplementedError('appBootstrapProvider must be overridden at startup');
});

final appPrefsServiceProvider = Provider<AppPreferencesService>((ref) {
  return AppPreferencesService(ref.watch(appBootstrapProvider).prefs);
});

final languageRepoProvider = Provider<LanguageRepository>((ref) {
  return ref.watch(appBootstrapProvider).languageRepo;
});

final apiClientProvider = Provider<MandliApiClient>((ref) {
  final prefs = ref.watch(appPrefsServiceProvider);
  return MandliApiClient(
    baseUrlProvider: prefs.getEffectiveApiBaseUrl,
    shopIdProvider: prefs.getOrCreateShopId,
  );
});

final audioOutputBusProvider = Provider<AudioOutputBus>((ref) {
  final bus = AudioOutputBus(api: ref.watch(apiClientProvider));
  ref.onDispose(bus.dispose);
  return bus;
});

final audioCaptureVadProvider = Provider<AudioCaptureVadService>((ref) {
  return AudioCaptureVadService(ref.watch(apiClientProvider));
});

class AppSessionState {
  const AppSessionState({
    required this.shopId,
    required this.shopName,
    required this.businessType,
    required this.uiLocale,
    required this.isOnline,
    required this.backendConnected,
    required this.pendingSyncCount,
    required this.autoVoiceEnabled,
    required this.isIntentionSpeaking,
    required this.refreshCounter,
    required this.apiBaseUrl,
    this.currentIntention,
    this.lastLocationNotice,
  });

  final String shopId;
  final String shopName;
  final String businessType;
  final String uiLocale;
  final bool isOnline;
  final bool backendConnected;
  final int pendingSyncCount;
  final bool autoVoiceEnabled;
  final bool isIntentionSpeaking;
  final int refreshCounter;
  final String apiBaseUrl;
  final ScreenIntentionPayload? currentIntention;
  final String? lastLocationNotice;

  AppSessionState copyWith({
    String? shopId,
    String? shopName,
    String? businessType,
    String? uiLocale,
    bool? isOnline,
    bool? backendConnected,
    int? pendingSyncCount,
    bool? autoVoiceEnabled,
    bool? isIntentionSpeaking,
    int? refreshCounter,
    String? apiBaseUrl,
    ScreenIntentionPayload? currentIntention,
    String? lastLocationNotice,
    bool clearLocationNotice = false,
  }) {
    return AppSessionState(
      shopId: shopId ?? this.shopId,
      shopName: shopName ?? this.shopName,
      businessType: businessType ?? this.businessType,
      uiLocale: uiLocale ?? this.uiLocale,
      isOnline: isOnline ?? this.isOnline,
      backendConnected: backendConnected ?? this.backendConnected,
      pendingSyncCount: pendingSyncCount ?? this.pendingSyncCount,
      autoVoiceEnabled: autoVoiceEnabled ?? this.autoVoiceEnabled,
      isIntentionSpeaking: isIntentionSpeaking ?? this.isIntentionSpeaking,
      refreshCounter: refreshCounter ?? this.refreshCounter,
      apiBaseUrl: apiBaseUrl ?? this.apiBaseUrl,
      currentIntention: currentIntention ?? this.currentIntention,
      lastLocationNotice:
          clearLocationNotice ? null : (lastLocationNotice ?? this.lastLocationNotice),
    );
  }
}

class AppSessionNotifier extends Notifier<AppSessionState> {
  StreamSubscription<List<ConnectivityResult>>? _connSub;
  IntentionGuideController? _intentionCtrl;

  @override
  AppSessionState build() {
    final prefs = ref.watch(appPrefsServiceProvider);
    final bus = ref.watch(audioOutputBusProvider);

    final initialAuto = prefs.getAutoVoiceEnabled();
    _intentionCtrl = IntentionGuideController(
      audioBus: bus,
      initialAutoVoice: initialAuto,
      onSpeakingChanged: (speaking) {
        if (state.isIntentionSpeaking != speaking) {
          state = state.copyWith(isIntentionSpeaking: speaking);
        }
      },
      onPayloadChanged: (payload) {
        state = state.copyWith(currentIntention: payload);
      },
    );

    ref.onDispose(() {
      _connSub?.cancel();
      _intentionCtrl?.dispose();
    });

    Future.microtask(() async {
      await _initConnectivity();
      await refreshPendingCount();
      await loadShopMetadata();
    });

    return AppSessionState(
      shopId: prefs.getOrCreateShopId(),
      shopName: 'Sri Lakshmi Kirana & General Store',
      businessType: 'kirana',
      uiLocale: prefs.getUiLanguage(),
      isOnline: true,
      backendConnected: true,
      pendingSyncCount: 0,
      autoVoiceEnabled: initialAuto,
      isIntentionSpeaking: false,
      refreshCounter: 0,
      apiBaseUrl: prefs.getEffectiveApiBaseUrl(),
    );
  }

  Future<void> _initConnectivity() async {
    try {
      final results = await Connectivity().checkConnectivity();
      final online = results.any((r) => r != ConnectivityResult.none);
      state = state.copyWith(isOnline: online);
      if (online) {
        unawaited(syncOfflineQueue());
      }
      _connSub = Connectivity().onConnectivityChanged.listen((next) {
        final nowOnline = next.any((r) => r != ConnectivityResult.none);
        final wasOffline = !state.isOnline;
        state = state.copyWith(isOnline: nowOnline);
        if (nowOnline && wasOffline) {
          unawaited(syncOfflineQueue());
          unawaited(loadShopMetadata());
        }
      });
    } catch (_) {
      // Assume online if connectivity plugin isn't supported in test environment
    }
  }

  Future<void> refreshPendingCount() async {
    final ops = await LocalDatabase.instance.listPendingOperations();
    state = state.copyWith(pendingSyncCount: ops.length);
  }

  Future<void> loadShopMetadata() async {
    try {
      final api = ref.read(apiClientProvider);
      final bus = ref.read(audioOutputBusProvider);
      final results = await Future.wait([
        api.getShops(),
        api.getVoiceCapabilities(),
      ]);
      final shopsRes = results[0] as Map<String, dynamic>;
      final caps = results[1] as VoiceCapabilities;

      bus.configureCapabilities(
        elevenLabsAvailable: caps.elevenlabsTtsAvailable,
        elevenLabsTeluguAvailable: caps.elevenlabsTeluguTtsAvailable,
      );

      final shops = (shopsRes['shops'] as List<dynamic>? ?? const []);
      final shop = shops.isNotEmpty && shops.first is Map<String, dynamic>
          ? shops.first as Map<String, dynamic>
          : null;
      state = state.copyWith(
        backendConnected: true,
        shopName: shop != null ? (shop['name'] ?? state.shopName).toString() : state.shopName,
        businessType: shop != null
            ? (shop['business_type'] ?? state.businessType).toString()
            : state.businessType,
      );
      unawaited(api.refreshOfflineCatalog());
    } catch (_) {
      state = state.copyWith(backendConnected: false);
    }
  }

  Future<void> setUiLocale(String locale) async {
    final prefs = ref.read(appPrefsServiceProvider);
    final repo = ref.read(languageRepoProvider);
    await prefs.setUiLanguage(locale);
    state = state.copyWith(uiLocale: locale, refreshCounter: state.refreshCounter + 1);

    if (state.isOnline) {
      final api = ref.read(apiClientProvider);
      final voiceLang = repo.voiceLocaleFor(locale);
      unawaited(
        api
            .updateShopConfig(
              businessType: state.businessType,
              defaultLanguage: locale,
            )
            .catchError((_) {}),
      );
      unawaited(
        api.getPaymentsOverview().then((ov) {
          return api.updatePaymentAccount(
            provider: 'All UPI Apps',
            bankName: ov.account.bankName,
            accountMasked: ov.account.accountMasked,
            upiId: ov.account.upiId,
            soundboxEnabled: ov.account.soundboxEnabled,
            soundboxLanguage: voiceLang,
          );
        }).catchError((_) {}),
      );
    }
  }

  Future<void> detectLanguageByLocation() async {
    final repo = ref.read(languageRepoProvider);
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) {
        state = state.copyWith(
          lastLocationNotice: 'Location service is off. Pick your state preset below.',
        );
        return;
      }

      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        state = state.copyWith(
          lastLocationNotice: 'Location permission denied. Pick your state preset below.',
        );
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.low,
          timeLimit: Duration(seconds: 7),
        ),
      );
      final match = repo.mapCoordinatesToLanguage(pos.latitude, pos.longitude);
      await setUiLocale(match.locale);
      state = state.copyWith(
        lastLocationNotice: '${match.regionName} → ${repo.packFor(match.locale).nativeName}',
      );
    } catch (_) {
      state = state.copyWith(
        lastLocationNotice: 'Could not read GPS location. Select your state below.',
      );
    }
  }

  Future<void> setBusinessType(String businessType) async {
    final api = ref.read(apiClientProvider);
    await api.updateShopConfig(
      businessType: businessType,
      defaultLanguage: state.uiLocale,
    );
    state = state.copyWith(
      businessType: businessType,
      refreshCounter: state.refreshCounter + 1,
    );
  }

  Future<void> setApiBaseUrl(String? url) async {
    final prefs = ref.read(appPrefsServiceProvider);
    await prefs.setApiBaseOverride(url);
    state = state.copyWith(
      apiBaseUrl: prefs.getEffectiveApiBaseUrl(),
      refreshCounter: state.refreshCounter + 1,
    );
    await loadShopMetadata();
  }

  Future<({int synced, int failed})> syncOfflineQueue() async {
    try {
      final res = await ref.read(apiClientProvider).syncOfflineQueue();
      await refreshPendingCount();
      if (res.synced > 0) {
        state = state.copyWith(refreshCounter: state.refreshCounter + 1);
      }
      return res;
    } catch (_) {
      await refreshPendingCount();
      return (synced: 0, failed: 0);
    }
  }

  void bumpRefresh() {
    state = state.copyWith(refreshCounter: state.refreshCounter + 1);
  }

  void toggleAutoVoice() {
    final next = !state.autoVoiceEnabled;
    ref.read(appPrefsServiceProvider).setAutoVoiceEnabled(next);
    state = state.copyWith(autoVoiceEnabled: next);
    _intentionCtrl?.setAutoVoiceEnabled(next);
  }

  void replayIntention() {
    _intentionCtrl?.replayCurrent(isOnline: state.isOnline);
  }

  void publishIntention(ScreenIntentionPayload payload) {
    _intentionCtrl?.publish(payload, isOnline: state.isOnline);
  }

  void clearLocationNotice() {
    state = state.copyWith(clearLocationNotice: true);
  }
}

final appSessionProvider =
    NotifierProvider<AppSessionNotifier, AppSessionState>(AppSessionNotifier.new);
