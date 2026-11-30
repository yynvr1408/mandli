import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../../core/config/env_config.dart';
import '../../core/providers/app_providers.dart';

class AppVersion implements Comparable<AppVersion> {
  const AppVersion({
    required this.major,
    required this.minor,
    required this.patch,
    required this.build,
  });

  final int major;
  final int minor;
  final int patch;
  final int build;

  String get displayLabel => '$major.$minor.$patch ($build)';

  static AppVersion? parse(String raw, {String? buildFallback}) {
    final cleaned = raw.trim();
    final match = RegExp(
      r'v?(\d+)\.(\d+)\.(\d+)(?:[+\-_.]*(?:build[._-]*)?(\d+))?',
      caseSensitive: false,
    ).firstMatch(cleaned);
    if (match == null) return null;

    final major = int.tryParse(match.group(1) ?? '') ?? 0;
    final minor = int.tryParse(match.group(2) ?? '') ?? 0;
    final patch = int.tryParse(match.group(3) ?? '') ?? 0;
    var build = int.tryParse(match.group(4) ?? '') ?? 0;
    if (build == 0 && buildFallback != null) {
      build = int.tryParse(buildFallback.trim()) ?? 0;
    }
    return AppVersion(major: major, minor: minor, patch: patch, build: build);
  }

  @override
  int compareTo(AppVersion other) {
    if (major != other.major) return major.compareTo(other.major);
    if (minor != other.minor) return minor.compareTo(other.minor);
    if (patch != other.patch) return patch.compareTo(other.patch);
    return build.compareTo(other.build);
  }

  bool isNewerThan(AppVersion installed) => compareTo(installed) > 0;
}

class AppReleaseInfo {
  const AppReleaseInfo({
    required this.tagName,
    required this.title,
    required this.notes,
    required this.version,
    required this.apkUrl,
    required this.assetName,
    required this.sizeBytes,
    this.publishedAt,
  });

  final String tagName;
  final String title;
  final String notes;
  final AppVersion version;
  final String apkUrl;
  final String assetName;
  final int sizeBytes;
  final String? publishedAt;

  static AppReleaseInfo? fromGitHubJson(Map<String, dynamic> json) {
    if (json['draft'] == true || json['prerelease'] == true) return null;
    final assets = (json['assets'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .toList();
    Map<String, dynamic>? apkAsset;
    for (final asset in assets) {
      final name = (asset['name'] ?? '').toString().toLowerCase();
      if (name.endsWith('.apk')) {
        apkAsset = asset;
        break;
      }
    }
    if (apkAsset == null) return null;

    final tagName = (json['tag_name'] ?? '').toString().trim();
    final assetName = (apkAsset['name'] ?? '').toString().trim();
    final apkUrl = (apkAsset['browser_download_url'] ?? '').toString().trim();
    if (apkUrl.isEmpty) return null;

    final parsed = AppVersion.parse(tagName) ?? AppVersion.parse(assetName);
    if (parsed == null) return null;

    return AppReleaseInfo(
      tagName: tagName,
      title: (json['name'] ?? tagName).toString().trim(),
      notes: (json['body'] ?? '').toString().trim(),
      version: parsed,
      apkUrl: apkUrl,
      assetName: assetName,
      sizeBytes: (apkAsset['size'] as num?)?.toInt() ?? 0,
      publishedAt: json['published_at']?.toString(),
    );
  }
}

enum UpdatePhase {
  idle,
  checking,
  upToDate,
  available,
  downloading,
  readyToInstall,
  needsPermission,
  installing,
  error,
}

class AppUpdateState {
  const AppUpdateState({
    this.phase = UpdatePhase.idle,
    this.installedVersion = const AppVersion(major: 1, minor: 0, patch: 0, build: 1),
    this.latestRelease,
    this.downloadProgress = 0,
    this.receivedBytes = 0,
    this.totalBytes = 0,
    this.downloadedFilePath,
    this.dismissedTag,
    this.errorMessage,
  });

  final UpdatePhase phase;
  final AppVersion installedVersion;
  final AppReleaseInfo? latestRelease;
  final double downloadProgress;
  final int receivedBytes;
  final int totalBytes;
  final String? downloadedFilePath;
  final String? dismissedTag;
  final String? errorMessage;

  bool get hasUpdateAvailable {
    final rel = latestRelease;
    if (rel == null) return false;
    return rel.version.isNewerThan(installedVersion);
  }

  bool get shouldShowStartupBanner {
    if (!hasUpdateAvailable) return false;
    if (dismissedTag != null && dismissedTag == latestRelease?.tagName) {
      return false;
    }
    return phase == UpdatePhase.available ||
        phase == UpdatePhase.downloading ||
        phase == UpdatePhase.readyToInstall ||
        phase == UpdatePhase.needsPermission;
  }

  AppUpdateState copyWith({
    UpdatePhase? phase,
    AppVersion? installedVersion,
    AppReleaseInfo? latestRelease,
    bool clearLatest = false,
    double? downloadProgress,
    int? receivedBytes,
    int? totalBytes,
    String? downloadedFilePath,
    bool clearFile = false,
    String? dismissedTag,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AppUpdateState(
      phase: phase ?? this.phase,
      installedVersion: installedVersion ?? this.installedVersion,
      latestRelease: clearLatest ? null : (latestRelease ?? this.latestRelease),
      downloadProgress: downloadProgress ?? this.downloadProgress,
      receivedBytes: receivedBytes ?? this.receivedBytes,
      totalBytes: totalBytes ?? this.totalBytes,
      downloadedFilePath:
          clearFile ? null : (downloadedFilePath ?? this.downloadedFilePath),
      dismissedTag: dismissedTag ?? this.dismissedTag,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

abstract class ApkInstallerBridge {
  Future<bool> canRequestPackageInstalls();
  Future<void> openInstallPermissionSettings();
  Future<void> installApk(String filePath);
}

class AndroidApkInstallerBridge implements ApkInstallerBridge {
  static const MethodChannel _channel = MethodChannel('com.mandli.businessos/updater');

  @override
  Future<bool> canRequestPackageInstalls() async {
    if (kIsWeb || !Platform.isAndroid) return false;
    final res = await _channel.invokeMethod<bool>('canRequestPackageInstalls');
    return res ?? false;
  }

  @override
  Future<void> openInstallPermissionSettings() async {
    if (kIsWeb || !Platform.isAndroid) return;
    await _channel.invokeMethod<bool>('openInstallPermissionSettings');
  }

  @override
  Future<void> installApk(String filePath) async {
    if (kIsWeb || !Platform.isAndroid) return;
    await _channel.invokeMethod<bool>('installApk', {'filePath': filePath});
  }
}

abstract class ReleaseFeedClient {
  Future<List<AppReleaseInfo>> fetchApkReleases();
  Future<void> downloadApk(
    String url,
    String destinationPath,
    void Function(int received, int total) onProgress,
  );
}

class GitHubReleaseFeedClient implements ReleaseFeedClient {
  GitHubReleaseFeedClient({Dio? dio})
      : _dio = dio ??
            Dio(
              BaseOptions(
                connectTimeout: const Duration(seconds: 15),
                receiveTimeout: const Duration(seconds: 45),
                headers: const {
                  'Accept': 'application/vnd.github+json',
                  'X-GitHub-Api-Version': '2022-11-28',
                },
              ),
            );

  final Dio _dio;

  @override
  Future<List<AppReleaseInfo>> fetchApkReleases() async {
    final url =
        'https://api.github.com/repos/${EnvConfig.githubRepoOwner}/${EnvConfig.githubRepoName}/releases?per_page=10';
    final resp = await _dio.get<dynamic>(url);
    final rawList = resp.data;
    if (rawList is! List<dynamic>) return const [];
    final out = <AppReleaseInfo>[];
    for (final row in rawList.whereType<Map<String, dynamic>>()) {
      final parsed = AppReleaseInfo.fromGitHubJson(row);
      if (parsed != null) out.add(parsed);
    }
    out.sort((a, b) => b.version.compareTo(a.version));
    return out;
  }

  @override
  Future<void> downloadApk(
    String url,
    String destinationPath,
    void Function(int received, int total) onProgress,
  ) async {
    await _dio.download(
      url,
      destinationPath,
      onReceiveProgress: onProgress,
      options: Options(receiveTimeout: const Duration(minutes: 4)),
    );
  }
}

final releaseFeedClientProvider = Provider<ReleaseFeedClient>((ref) {
  return GitHubReleaseFeedClient();
});

final apkInstallerBridgeProvider = Provider<ApkInstallerBridge>((ref) {
  return AndroidApkInstallerBridge();
});

final updateTempDirProvider = Provider<Future<Directory> Function()>((ref) {
  return getTemporaryDirectory;
});

class AppUpdateNotifier extends Notifier<AppUpdateState> {
  static const String _dismissedKey = 'mandli_dismissed_update_tag';
  static bool get supportsAndroidUpdater =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
  bool _startupChecked = false;

  @override
  AppUpdateState build() {
    final prefs = ref.watch(appBootstrapProvider).prefs;
    final dismissed = prefs.getString(_dismissedKey);
    Future.microtask(_loadInstalledVersion);
    return AppUpdateState(dismissedTag: dismissed);
  }

  Future<AppVersion> _loadInstalledVersion() async {
    try {
      final info = await PackageInfo.fromPlatform();
      final parsed = AppVersion.parse(
        info.version,
        buildFallback: info.buildNumber,
      );
      if (parsed != null) {
        state = state.copyWith(installedVersion: parsed);
        return parsed;
      }
    } catch (_) {
      // Tests without platform channel keep default installedVersion cleanly.
    }
    return state.installedVersion;
  }

  Future<void> ensureStartupCheck({required bool isOnline}) async {
    if (!supportsAndroidUpdater || _startupChecked || !isOnline) return;
    _startupChecked = true;
    await checkForUpdates(silent: true);
  }

  Future<void> checkForUpdates({bool silent = false}) async {
    if (!supportsAndroidUpdater) return;
    if (state.phase == UpdatePhase.checking || state.phase == UpdatePhase.downloading) {
      return;
    }
    if (!silent) {
      state = state.copyWith(phase: UpdatePhase.checking, clearError: true);
    }

    try {
      final installed = await _loadInstalledVersion();
      final releases = await ref.read(releaseFeedClientProvider).fetchApkReleases();
      if (releases.isEmpty) {
        if (!silent) {
          state = state.copyWith(
            phase: UpdatePhase.upToDate,
            clearLatest: true,
          );
        }
        return;
      }

      final newest = releases.first;
      if (newest.version.isNewerThan(installed)) {
        state = state.copyWith(
          phase: UpdatePhase.available,
          latestRelease: newest,
          clearError: true,
        );
      } else if (!silent) {
        state = state.copyWith(
          phase: UpdatePhase.upToDate,
          latestRelease: newest,
          clearError: true,
        );
      }
    } catch (e) {
      if (!silent) {
        state = state.copyWith(
          phase: UpdatePhase.error,
          errorMessage: 'Could not check GitHub Releases: $e',
        );
      }
    }
  }

  Future<void> downloadAndInstall() async {
    if (!supportsAndroidUpdater) return;
    final release = state.latestRelease;
    if (release == null || state.phase == UpdatePhase.downloading) return;

    state = state.copyWith(
      phase: UpdatePhase.downloading,
      downloadProgress: 0,
      receivedBytes: 0,
      totalBytes: release.sizeBytes,
      clearError: true,
    );

    try {
      final tmpDir = await ref.read(updateTempDirProvider)();
      final updatesDir = Directory(p.join(tmpDir.path, 'updates'));
      if (await updatesDir.exists()) {
        await for (final entry in updatesDir.list()) {
          if (entry is File && entry.path.toLowerCase().endsWith('.apk')) {
            await entry.delete().catchError((_) => entry);
          }
        }
      } else {
        await updatesDir.create(recursive: true);
      }

      final safeName = release.assetName.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
      final apkPath = p.join(updatesDir.path, safeName);

      await ref.read(releaseFeedClientProvider).downloadApk(
        release.apkUrl,
        apkPath,
        (received, total) {
          final effectiveTotal = total > 0 ? total : release.sizeBytes;
          final pct = effectiveTotal > 0 ? (received / effectiveTotal).clamp(0.0, 1.0) : 0.0;
          state = state.copyWith(
            phase: UpdatePhase.downloading,
            downloadProgress: pct,
            receivedBytes: received,
            totalBytes: effectiveTotal,
          );
        },
      );

      state = state.copyWith(
        phase: UpdatePhase.readyToInstall,
        downloadProgress: 1.0,
        downloadedFilePath: apkPath,
      );
      await installDownloadedApk();
    } catch (e) {
      state = state.copyWith(
        phase: UpdatePhase.error,
        errorMessage: 'Update download failed: $e',
      );
    }
  }

  Future<void> installDownloadedApk() async {
    if (!supportsAndroidUpdater) return;
    final path = state.downloadedFilePath;
    if (path == null || path.isEmpty) return;
    final bridge = ref.read(apkInstallerBridgeProvider);

    try {
      final allowed = await bridge.canRequestPackageInstalls();
      if (!allowed) {
        state = state.copyWith(phase: UpdatePhase.needsPermission, clearError: true);
        return;
      }
      state = state.copyWith(phase: UpdatePhase.installing, clearError: true);
      await bridge.installApk(path);
      state = state.copyWith(phase: UpdatePhase.readyToInstall);
    } catch (e) {
      state = state.copyWith(
        phase: UpdatePhase.error,
        errorMessage: 'Could not open Android installer: $e',
      );
    }
  }

  Future<void> openPermissionSettings() async {
    if (!supportsAndroidUpdater) return;
    await ref.read(apkInstallerBridgeProvider).openInstallPermissionSettings();
  }

  /// Refreshes the Android package-install permission after returning from Settings.
  /// Keeps the downloaded APK and exposes the Install action without another download.
  Future<void> refreshInstallPermission() async {
    if (!supportsAndroidUpdater || state.phase != UpdatePhase.needsPermission) return;
    final path = state.downloadedFilePath;
    if (path == null || path.isEmpty) return;
    try {
      final allowed = await ref.read(apkInstallerBridgeProvider).canRequestPackageInstalls();
      if (allowed) {
        state = state.copyWith(phase: UpdatePhase.readyToInstall, clearError: true);
      }
    } catch (_) {
      // Keep the permission prompt visible; Settings retains its explicit Retry action.
    }
  }

  Future<void> dismissBanner() async {
    final tag = state.latestRelease?.tagName;
    if (tag == null) return;
    await ref.read(appBootstrapProvider).prefs.setString(_dismissedKey, tag);
    state = state.copyWith(dismissedTag: tag);
  }
}

final appUpdateProvider =
    NotifierProvider<AppUpdateNotifier, AppUpdateState>(AppUpdateNotifier.new);
