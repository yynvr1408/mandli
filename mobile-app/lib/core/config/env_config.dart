import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

class EnvConfig {
  EnvConfig._();

  static const String _defaultRenderUrl = 'https://mandli.onrender.com';
  static const String _legacyRenderHost = 'mandli-api.onrender.com';

  static const String compiledApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: _defaultRenderUrl,
  );

  static const String githubRepoOwner = 'yynvr1408';
  static const String githubRepoName = 'mandli';

  static const String shopIdStorageKey = 'mandli_sandbox_shop_id';
  static const String uiLangStorageKey = 'mandli_ui_language';
  static const String autoVoiceStorageKey = 'mandli_auto_voice_guide';
  static const String apiOverrideStorageKey = 'mandli_api_base_override';

  static String normalizeBaseUrl(String raw) {
    final cleaned = raw.trim().replaceAll(RegExp(r'/+$'), '');
    if (cleaned.isEmpty) return _defaultRenderUrl;
    final lower = cleaned.toLowerCase();
    // Migrate retired Render service hostname automatically on upgraded installs.
    if (lower == _legacyRenderHost ||
        lower == 'http://$_legacyRenderHost' ||
        lower == 'https://$_legacyRenderHost') {
      return _defaultRenderUrl;
    }
    if (lower.startsWith('http://') || lower.startsWith('https://')) {
      return cleaned;
    }
    final isLocal = RegExp(r'^(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$', caseSensitive: false)
        .hasMatch(cleaned);
    return '${isLocal ? 'http' : 'https'}://$cleaned';
  }
}

class AppPreferencesService {
  AppPreferencesService(this._prefs);

  final SharedPreferences _prefs;
  static const Uuid _uuid = Uuid();
  static final RegExp _sandboxPattern = RegExp(r'^sandbox-[a-z0-9]{6,24}$');

  String getOrCreateShopId() {
    final existing = _prefs.getString(EnvConfig.shopIdStorageKey);
    if (existing != null && _sandboxPattern.hasMatch(existing)) {
      return existing;
    }
    final compact = _uuid.v4().replaceAll('-', '').substring(0, 10);
    final created = 'sandbox-$compact';
    _prefs.setString(EnvConfig.shopIdStorageKey, created);
    return created;
  }

  Future<void> setShopId(String shopId) async {
    await _prefs.setString(EnvConfig.shopIdStorageKey, shopId);
  }

  String getUiLanguage({String? deviceLanguageCode}) {
    final saved = _prefs.getString(EnvConfig.uiLangStorageKey);
    if (saved != null && saved.isNotEmpty) return saved;
    final code = (deviceLanguageCode ?? PlatformDispatcher.instance.locale.languageCode)
        .toLowerCase();
    const supported = {
      'en', 'hi', 'te', 'ta', 'kn', 'ml', 'mr', 'gu', 'bn', 'pa', 'or', 'as', 'ur',
    };
    if (supported.contains(code)) return '$code-IN';
    return 'en-IN';
  }

  Future<void> setUiLanguage(String locale) async {
    await _prefs.setString(EnvConfig.uiLangStorageKey, locale);
  }

  bool getAutoVoiceEnabled() {
    return _prefs.getBool(EnvConfig.autoVoiceStorageKey) ?? true;
  }

  Future<void> setAutoVoiceEnabled(bool enabled) async {
    await _prefs.setBool(EnvConfig.autoVoiceStorageKey, enabled);
  }

  String getEffectiveApiBaseUrl() {
    final overrideUrl = _prefs.getString(EnvConfig.apiOverrideStorageKey);
    if (overrideUrl != null && overrideUrl.trim().isNotEmpty) {
      return EnvConfig.normalizeBaseUrl(overrideUrl);
    }
    return EnvConfig.normalizeBaseUrl(EnvConfig.compiledApiBaseUrl);
  }

  Future<void> setApiBaseOverride(String? url) async {
    if (url == null || url.trim().isEmpty) {
      await _prefs.remove(EnvConfig.apiOverrideStorageKey);
    } else {
      await _prefs.setString(EnvConfig.apiOverrideStorageKey, EnvConfig.normalizeBaseUrl(url));
    }
  }
}
