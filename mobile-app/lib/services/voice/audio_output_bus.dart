import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:just_audio/just_audio.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../../core/i18n/speech_formatter.dart';
import '../../core/network/api_client.dart';

enum SpeechSource { user, autoIntention }

class TtsPlaybackResult {
  const TtsPlaybackResult({
    required this.spoken,
    required this.provider,
    this.reason,
  });

  final bool spoken;
  final String provider;
  final String? reason;
}

class _CachedClip {
  const _CachedClip({
    required this.base64,
    required this.mimeType,
    required this.provider,
  });

  final String base64;
  final String mimeType;
  final String provider;
}

/// Abstract audio transport seam so tests can verify single-speaker sequence locking
/// without requiring live native platform plugins.
abstract class AudioTransportBackend {
  Future<void> playBase64Audio(
    String base64Audio,
    String mimeType,
    String cacheKey,
    VoidCallback onComplete,
  );
  Future<void> speakOsTts(String spokenText, String locale, VoidCallback onComplete);
  Future<void> stopAll();
  void dispose();
}

class NativeAudioTransportBackend implements AudioTransportBackend {
  AudioPlayer? _player;
  FlutterTts? _flutterTts;
  StreamSubscription<PlayerState>? _playerSub;
  VoidCallback? _activeComplete;

  AudioPlayer _ensurePlayer() {
    _player ??= AudioPlayer();
    return _player!;
  }

  FlutterTts _ensureTts() {
    if (_flutterTts == null) {
      _flutterTts = FlutterTts();
      _flutterTts!.setCompletionHandler(() {
        final cb = _activeComplete;
        _activeComplete = null;
        cb?.call();
      });
      _flutterTts!.setCancelHandler(() {
        _activeComplete = null;
      });
      _flutterTts!.setErrorHandler((_) {
        final cb = _activeComplete;
        _activeComplete = null;
        cb?.call();
      });
    }
    return _flutterTts!;
  }

  @override
  Future<void> playBase64Audio(
    String base64Audio,
    String mimeType,
    String cacheKey,
    VoidCallback onComplete,
  ) async {
    await stopAll();
    _activeComplete = onComplete;
    final player = _ensurePlayer();

    _playerSub?.cancel();
    _playerSub = player.playerStateStream.listen((state) {
      if (state.processingState == ProcessingState.completed) {
        final cb = _activeComplete;
        _activeComplete = null;
        cb?.call();
      }
    });

    if (kIsWeb) {
      await player.setUrl('data:$mimeType;base64,$base64Audio');
    } else {
      final dir = await getTemporaryDirectory();
      final hash = base64Url.encode(utf8.encode(cacheKey)).replaceAll('=', '');
      final safeName = hash.length > 40 ? hash.substring(0, 40) : hash;
      final file = File(p.join(dir.path, 'mandli_tts_$safeName.mp3'));
      if (!await file.exists()) {
        await file.writeAsBytes(base64Decode(base64Audio), flush: true);
      }
      await player.setFilePath(file.path);
    }

    await player.play();
  }

  @override
  Future<void> speakOsTts(
    String spokenText,
    String locale,
    VoidCallback onComplete,
  ) async {
    await stopAll();
    _activeComplete = onComplete;
    final tts = _ensureTts();
    await tts.setLanguage(locale);
    try {
      final rawVoices = await tts.getVoices;
      if (rawVoices is List && rawVoices.isNotEmpty) {
        final target = locale.replaceAll('_', '-').toLowerCase();
        final prefix = target.split('-').first;
        Map<String, String>? bestVoice;
        var bestScore = -1;
        for (final item in rawVoices) {
          if (item is! Map) continue;
          final name = (item['name'] ?? '').toString();
          final vLocale = (item['locale'] ?? '').toString().replaceAll('_', '-').toLowerCase();
          if (vLocale != target && !vLocale.startsWith(prefix)) continue;
          final lowerName = name.toLowerCase();
          final isIndianLocale =
              vLocale == 'en-in' || vLocale == 'hi-in' || vLocale == 'te-in' || vLocale.endsWith('-in');
          const indianHints = <String>[
            'india',
            'indian',
            'neerja',
            'prabhat',
            'heera',
            'ravi',
            'rishi',
            'veena',
            'lekha',
            'shruti',
            'mohan',
            'swara',
            'madhur',
            'te-in-x-',
            'hi-in-x-',
            'en-in-x-',
          ];
          var score = vLocale == target ? 120 : 20;
          if (isIndianLocale) score += 80;
          if (indianHints.any(lowerName.contains)) score += 35;
          if (lowerName.contains('network') || lowerName.contains('natural') || lowerName.contains('neural') || lowerName.contains('google')) {
            score += 25;
          }
          if (lowerName.contains('espeak')) score -= 80;
          if (score > bestScore) {
            bestScore = score;
            bestVoice = {'name': name, 'locale': (item['locale'] ?? locale).toString()};
          }
        }
        if (bestVoice != null) {
          await tts.setVoice(bestVoice);
        }
      }
    } catch (_) {
      // Safe fallback when platform engine does not expose getVoices/setVoice
    }
    final isIndic = locale.toLowerCase().startsWith('te') || locale.toLowerCase().startsWith('hi');
    await tts.setSpeechRate(kIsWeb ? (isIndic ? 0.93 : 0.97) : (isIndic ? 0.47 : 0.50));
    await tts.setVolume(1.0);
    await tts.speak(spokenText);
  }

  @override
  Future<void> stopAll() async {
    _activeComplete = null;
    await _playerSub?.cancel();
    _playerSub = null;
    if (_player != null) {
      try {
        await _player!.stop();
      } catch (_) {}
    }
    if (_flutterTts != null) {
      try {
        await _flutterTts!.stop();
      } catch (_) {}
    }
  }

  @override
  void dispose() {
    _playerSub?.cancel();
    _player?.dispose();
    _flutterTts?.stop();
  }
}

/// Single-Speaker Audio Output Bus:
/// 1. Preempts queued auto-intention voices synchronously when user presses Talk / Hear.
/// 2. Cancels stale ElevenLabs HTTP requests via `CancelToken` + monotonic `_speechSeq`.
/// 3. Expands currency marks (`₹`, `Rs.`) and units via [SpeechFormatter] before fallback OS TTS.
class AudioOutputBus {
  AudioOutputBus({
    required this._api,
    AudioTransportBackend? backend,
  })  : _backend = backend ?? NativeAudioTransportBackend();

  final MandliApiClient _api;
  final AudioTransportBackend _backend;

  final Map<String, _CachedClip> _cache = {};
  final Set<VoidCallback> _preemptListeners = {};

  int _speechSeq = 0;
  CancelToken? _activeCancelToken;
  VoidCallback? _activeOnEnd;

  bool _capsResolved = false;
  bool _elevenLabsAvailable = false;
  bool _elevenLabsTeluguAvailable = false;
  Future<void>? _capsInFlight;

  void configureCapabilities({
    required bool elevenLabsAvailable,
    required bool elevenLabsTeluguAvailable,
  }) {
    _elevenLabsAvailable = elevenLabsAvailable;
    _elevenLabsTeluguAvailable = elevenLabsTeluguAvailable;
    _capsResolved = true;
  }

  VoidCallback subscribePreempt(VoidCallback listener) {
    _preemptListeners.add(listener);
    return () => _preemptListeners.remove(listener);
  }

  void preemptAutoVoice() {
    for (final cb in List<VoidCallback>.from(_preemptListeners)) {
      cb();
    }
    stop();
  }

  void _notifyActiveEnd() {
    final cb = _activeOnEnd;
    _activeOnEnd = null;
    cb?.call();
  }

  Future<void> _stopMediaOnly() async {
    if (_activeCancelToken != null && !_activeCancelToken!.isCancelled) {
      _activeCancelToken!.cancel('Superseded by newer speech');
    }
    _activeCancelToken = null;
    await _backend.stopAll();
    _notifyActiveEnd();
  }

  void stop() {
    _speechSeq += 1;
    unawaited(_stopMediaOnly());
  }

  Future<void> _ensureCapabilities() async {
    if (_capsResolved) return;
    _capsInFlight ??= _api.getVoiceCapabilities().then((caps) {
      configureCapabilities(
        elevenLabsAvailable: caps.elevenlabsTtsAvailable,
        elevenLabsTeluguAvailable: caps.elevenlabsTeluguTtsAvailable,
      );
    }).catchError((_) {
      // Allow retry later when connection recovers
    }).whenComplete(() {
      _capsInFlight = null;
    });

    await _capsInFlight!.timeout(
      const Duration(milliseconds: 3500),
      onTimeout: () {},
    );
  }

  Future<TtsPlaybackResult> speakSmart(
    String text, {
    required String locale,
    required bool isOnline,
    VoidCallback? onEnd,
    SpeechSource source = SpeechSource.user,
  }) async {
    if (text.trim().isEmpty) {
      onEnd?.call();
      return const TtsPlaybackResult(spoken: false, provider: 'empty');
    }

    if (source == SpeechSource.user) {
      for (final cb in List<VoidCallback>.from(_preemptListeners)) {
        cb();
      }
    }

    final mySeq = ++_speechSeq;
    await _stopMediaOnly();

    if (mySeq != _speechSeq) {
      onEnd?.call();
      return const TtsPlaybackResult(spoken: false, provider: 'superseded');
    }

    final cacheKey = '$locale::$text';
    final cached = _cache[cacheKey];
    if (cached != null) {
      try {
        _activeOnEnd = onEnd;
        await _backend.playBase64Audio(
          cached.base64,
          cached.mimeType,
          cacheKey,
          () {
            if (_activeOnEnd == onEnd) {
              _notifyActiveEnd();
            }
          },
        );
        if (mySeq != _speechSeq) {
          await _stopMediaOnly();
          return const TtsPlaybackResult(spoken: false, provider: 'superseded');
        }
        return TtsPlaybackResult(spoken: true, provider: cached.provider);
      } catch (_) {
        if (mySeq != _speechSeq) {
          onEnd?.call();
          return const TtsPlaybackResult(spoken: false, provider: 'superseded');
        }
      }
    }

    if (isOnline && !_capsResolved) {
      await _ensureCapabilities();
      if (mySeq != _speechSeq) {
        onEnd?.call();
        return const TtsPlaybackResult(spoken: false, provider: 'superseded');
      }
    }

    final isTelugu = locale.toLowerCase().startsWith('te');
    final canTryCloud = isOnline &&
        (!_capsResolved ||
            (_elevenLabsAvailable && (!isTelugu || _elevenLabsTeluguAvailable)));

    if (canTryCloud) {
      final token = CancelToken();
      _activeCancelToken = token;
      try {
        final normalizedSpeech = SpeechFormatter.formatForSpeech(text, locale);
        final cloudRes = await _api.synthesizeSpeech(
          normalizedSpeech,
          locale,
          cancelToken: token,
        );
        if (_activeCancelToken == token) _activeCancelToken = null;
        if (mySeq != _speechSeq) {
          onEnd?.call();
          return const TtsPlaybackResult(spoken: false, provider: 'superseded');
        }
        if (cloudRes.available &&
            cloudRes.audioBase64 != null &&
            cloudRes.audioBase64!.isNotEmpty) {
          final mime = cloudRes.mimeType ?? 'audio/mpeg';
          _cache[cacheKey] = _CachedClip(
            base64: cloudRes.audioBase64!,
            mimeType: mime,
            provider: cloudRes.provider,
          );
          _activeOnEnd = onEnd;
          await _backend.playBase64Audio(
            cloudRes.audioBase64!,
            mime,
            cacheKey,
            () {
              if (_activeOnEnd == onEnd) {
                _notifyActiveEnd();
              }
            },
          );
          if (mySeq != _speechSeq) {
            await _stopMediaOnly();
            return const TtsPlaybackResult(spoken: false, provider: 'superseded');
          }
          return TtsPlaybackResult(spoken: true, provider: cloudRes.provider);
        }
      } catch (_) {
        if (_activeCancelToken == token) _activeCancelToken = null;
        if (mySeq != _speechSeq) {
          onEnd?.call();
          return const TtsPlaybackResult(spoken: false, provider: 'superseded');
        }
      }
    }

    if (mySeq != _speechSeq) {
      onEnd?.call();
      return const TtsPlaybackResult(spoken: false, provider: 'superseded');
    }

    try {
      final formatted = SpeechFormatter.formatForSpeech(text, locale);
      _activeOnEnd = onEnd;
      await _backend.speakOsTts(formatted, locale, () {
        if (_activeOnEnd == onEnd) {
          _notifyActiveEnd();
        }
      });
      return const TtsPlaybackResult(spoken: true, provider: 'device_flutter_tts');
    } catch (e) {
      _notifyActiveEnd();
      return TtsPlaybackResult(
        spoken: false,
        provider: 'text_only',
        reason: e.toString(),
      );
    }
  }

  void dispose() {
    stop();
    _backend.dispose();
  }
}
