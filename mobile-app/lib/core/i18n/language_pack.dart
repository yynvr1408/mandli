import 'dart:convert';

import 'package:flutter/services.dart';

class LanguagePack {
  const LanguagePack({
    required this.locale,
    required this.name,
    required this.nativeName,
    required this.direction,
    required this.voiceSupported,
    required this.voiceLocaleFallback,
    required this.strings,
  });

  final String locale;
  final String name;
  final String nativeName;
  final String direction;
  final bool voiceSupported;
  final String voiceLocaleFallback;
  final Map<String, String> strings;

  bool get isRtl => direction.toLowerCase() == 'rtl';

  String tr(String key, [String? fallback]) {
    final val = strings[key];
    if (val != null && val.isNotEmpty) return val;
    return fallback ?? key;
  }

  factory LanguagePack.fromJson(Map<String, dynamic> json) {
    final rawStrings = (json['strings'] as Map<String, dynamic>? ?? const {});
    return LanguagePack(
      locale: (json['locale'] ?? 'en-IN').toString(),
      name: (json['name'] ?? 'English').toString(),
      nativeName: (json['nativeName'] ?? 'English').toString(),
      direction: (json['direction'] ?? 'ltr').toString(),
      voiceSupported: json['voiceSupported'] as bool? ?? false,
      voiceLocaleFallback: (json['voiceLocaleFallback'] ?? 'en-IN').toString(),
      strings: rawStrings.map((k, v) => MapEntry(k, v.toString())),
    );
  }
}

class StateGeoBox {
  const StateGeoBox({
    required this.state,
    required this.locale,
    required this.minLat,
    required this.maxLat,
    required this.minLon,
    required this.maxLon,
  });

  final String state;
  final String locale;
  final double minLat;
  final double maxLat;
  final double minLon;
  final double maxLon;

  factory StateGeoBox.fromJson(Map<String, dynamic> json) {
    return StateGeoBox(
      state: (json['state'] ?? '').toString(),
      locale: (json['locale'] ?? 'en-IN').toString(),
      minLat: (json['minLat'] as num).toDouble(),
      maxLat: (json['maxLat'] as num).toDouble(),
      minLon: (json['minLon'] as num).toDouble(),
      maxLon: (json['maxLon'] as num).toDouble(),
    );
  }
}

class StateLanguagePreset {
  const StateLanguagePreset({required this.state, required this.locale});
  final String state;
  final String locale;

  factory StateLanguagePreset.fromJson(Map<String, dynamic> json) {
    return StateLanguagePreset(
      state: (json['state'] ?? '').toString(),
      locale: (json['locale'] ?? 'en-IN').toString(),
    );
  }
}

class RegionLanguageMatch {
  const RegionLanguageMatch({
    required this.regionName,
    required this.locale,
    required this.method,
  });

  final String regionName;
  final String locale;
  final String method;
}

class LanguageRepository {
  LanguageRepository({
    required this.packs,
    required this.intentMap,
    required this.categoryMap,
    required this.itemNameMap,
    required this.stateBoxes,
    required this.statePresets,
  });

  final List<LanguagePack> packs;
  final Map<String, Map<String, String>> intentMap;
  final Map<String, Map<String, String>> categoryMap;
  final Map<String, Map<String, String>> itemNameMap;
  final List<StateGeoBox> stateBoxes;
  final List<StateLanguagePreset> statePresets;

  static Future<LanguageRepository> loadFromAssets() async {
    final packsJson = await rootBundle.loadString('assets/i18n/packs.json');
    final domainJson = await rootBundle.loadString('assets/i18n/domain.json');
    return parseJsonStrings(packsJson, domainJson);
  }

  static LanguageRepository parseJsonStrings(String packsJson, String domainJson) {
    final packsRoot = jsonDecode(packsJson) as Map<String, dynamic>;
    final domainRoot = jsonDecode(domainJson) as Map<String, dynamic>;

    final packs = (packsRoot['packs'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(LanguagePack.fromJson)
        .toList();

    Map<String, Map<String, String>> parseNested(String key) {
      final raw = domainRoot[key] as Map<String, dynamic>? ?? const {};
      return raw.map((lang, inner) {
        final m = inner as Map<String, dynamic>? ?? const {};
        return MapEntry(lang, m.map((k, v) => MapEntry(k, v.toString())));
      });
    }

    final boxes = (domainRoot['stateBoxes'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(StateGeoBox.fromJson)
        .toList();

    final presets = (domainRoot['statePresets'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(StateLanguagePreset.fromJson)
        .toList();

    return LanguageRepository(
      packs: packs,
      intentMap: parseNested('intentMap'),
      categoryMap: parseNested('categoryMap'),
      itemNameMap: parseNested('itemNameMap'),
      stateBoxes: boxes,
      statePresets: presets,
    );
  }

  LanguagePack packFor(String locale) {
    return packs.firstWhere(
      (p) => p.locale == locale,
      orElse: () => packs.firstWhere(
        (p) => p.locale == 'en-IN',
        orElse: () => packs.first,
      ),
    );
  }

  String voiceLocaleFor(String uiLocale) {
    final pack = packFor(uiLocale);
    return pack.voiceSupported ? pack.locale : pack.voiceLocaleFallback;
  }

  String translateIntent(String intent, String locale) {
    final prefix = locale.split('-').first.toLowerCase();
    return intentMap[prefix]?[intent] ??
        intentMap['en']?[intent] ??
        intent.replaceAll('_', ' ');
  }

  String translateCategory(String category, String locale) {
    final prefix = locale.split('-').first.toLowerCase();
    final key = category.trim().toLowerCase();
    return categoryMap[prefix]?[key] ?? category;
  }

  String translateItem(String name, String locale) {
    if (name.trim().isEmpty) return name;
    final prefix = locale.split('-').first.toLowerCase();
    if (prefix == 'en') return name;
    return itemNameMap[prefix]?[name.trim().toLowerCase()] ?? name;
  }

  RegionLanguageMatch mapCoordinatesToLanguage(double lat, double lon) {
    for (final box in stateBoxes) {
      if (lat >= box.minLat &&
          lat <= box.maxLat &&
          lon >= box.minLon &&
          lon <= box.maxLon) {
        return RegionLanguageMatch(
          regionName: box.state,
          locale: box.locale,
          method: 'gps_coordinates',
        );
      }
    }
    return const RegionLanguageMatch(
      regionName: 'India (Default)',
      locale: 'en-IN',
      method: 'gps_coordinates',
    );
  }
}
