import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

import '../../core/network/api_client.dart';

class CloudRecordingController {
  CloudRecordingController({
    required this._onStop,
    required this._onCancel,
  });

  final Future<void> Function() _onStop;
  final Future<void> Function() _onCancel;

  Future<void> stop() => _onStop();
  Future<void> cancel() => _onCancel();
}

/// Native voice capture using `record` amplitude metering (`dBFS`) for
/// automatic hands-free end-of-speech upload after ~1.2s of silence.
class AudioCaptureVadService {
  AudioCaptureVadService(this._api);

  final MandliApiClient _api;

  static const Duration _sampleInterval = Duration(milliseconds: 80);
  static const int _beepGraceMs = 280;
  static const int _silenceStopMs = 1200;
  static const int _noSpeechTimeoutMs = 8500;
  static const int _maxUtteranceMs = 22000;

  Future<CloudRecordingController?> startRecording({
    required String language,
    required void Function(bool listening) onListeningChange,
    required VoidCallback onProcessingStart,
    required Future<void> Function(String transcript) onTranscript,
    required VoidCallback onNoSpeech,
    required void Function(String message) onError,
  }) async {
    final recorder = AudioRecorder();
    if (!await recorder.hasPermission()) {
      onListeningChange(false);
      onError('Microphone permission denied. Tap a quick phrase or type below.');
      await recorder.dispose();
      return null;
    }

    String? outputPath;
    if (!kIsWeb) {
      final dir = await getTemporaryDirectory();
      outputPath = p.join(
        dir.path,
        'mandli_voice_${DateTime.now().millisecondsSinceEpoch}.m4a',
      );
    }

    var closed = false;
    var cancelled = false;
    var timedOut = false;
    StreamSubscription<Amplitude>? ampSub;
    Timer? watchdogTimer;

    final startedAt = DateTime.now();
    var speechStarted = false;
    var lastSpeechAt = startedAt;
    var noiseSamples = 0;
    var noiseSum = 0.0;

    Future<void> finish({required bool discard, required bool noSpeech}) async {
      if (closed) return;
      closed = true;
      cancelled = discard;
      timedOut = noSpeech;

      await ampSub?.cancel();
      ampSub = null;
      watchdogTimer?.cancel();
      watchdogTimer = null;

      String? recordedPath;
      try {
        recordedPath = await recorder.stop();
      } catch (_) {
        recordedPath = null;
      } finally {
        await recorder.dispose();
        onListeningChange(false);
      }

      if (timedOut) {
        onNoSpeech();
        return;
      }
      if (cancelled || recordedPath == null || recordedPath.isEmpty) {
        if (!kIsWeb && recordedPath != null) {
          final file = File(recordedPath);
          if (await file.exists()) {
            await file.delete().catchError((_) => file);
          }
        }
        return;
      }

      onProcessingStart();
      try {
        Uint8List bytes;
        var filename = 'recording.m4a';
        if (kIsWeb) {
          onError('Web cloud recording upload unsupported here; type or hold button.');
          return;
        } else {
          final file = File(recordedPath);
          bytes = await file.readAsBytes();
          await file.delete().catchError((_) => file);
        }

        if (bytes.isEmpty) {
          onNoSpeech();
          return;
        }

        final res = await _api.transcribeAudioBytes(bytes, filename, language);
        if (res.available && res.transcript != null && res.transcript!.trim().isNotEmpty) {
          await onTranscript(res.transcript!.trim());
        } else if (res.available) {
          onNoSpeech();
        } else {
          onError(res.notice.isNotEmpty
              ? res.notice
              : 'Could not transcribe audio. Try typing below.');
        }
      } catch (_) {
        onError('Could not transcribe audio. Try speaking again or typing below.');
      }
    }

    try {
      await recorder.start(
        const RecordConfig(
          encoder: AudioEncoder.aacLc,
          bitRate: 64000,
          sampleRate: 16000,
          numChannels: 1,
        ),
        path: outputPath ?? '',
      );
      onListeningChange(true);

      ampSub = recorder.onAmplitudeChanged(_sampleInterval).listen((amp) {
        if (closed) return;
        final now = DateTime.now();
        final elapsedMs = now.difference(startedAt).inMilliseconds;
        if (elapsedMs < _beepGraceMs) return;

        // Normalize dBFS (-160..0) to roughly 0..1 ambient energy scale
        final db = amp.current.clamp(-80.0, 0.0);
        final linearLevel = ((db + 60.0) / 60.0).clamp(0.0, 1.0);

        if (!speechStarted && noiseSamples < 6) {
          noiseSamples += 1;
          noiseSum += linearLevel;
        }
        final avgNoise = noiseSamples > 0 ? noiseSum / noiseSamples : 0.2;
        final threshold = (avgNoise + 0.14).clamp(0.28, 0.55);

        if (linearLevel >= threshold) {
          speechStarted = true;
          lastSpeechAt = now;
        } else if (speechStarted && now.difference(lastSpeechAt).inMilliseconds >= _silenceStopMs) {
          unawaited(finish(discard: false, noSpeech: false));
        } else if (!speechStarted && elapsedMs >= _noSpeechTimeoutMs) {
          unawaited(finish(discard: true, noSpeech: true));
        } else if (elapsedMs >= _maxUtteranceMs) {
          unawaited(finish(discard: !speechStarted, noSpeech: !speechStarted));
        }
      });

      watchdogTimer = Timer(
        const Duration(milliseconds: _maxUtteranceMs + 500),
        () => unawaited(finish(discard: !speechStarted, noSpeech: !speechStarted)),
      );

      return CloudRecordingController(
        onStop: () => finish(discard: false, noSpeech: false),
        onCancel: () => finish(discard: true, noSpeech: false),
      );
    } catch (_) {
      await recorder.dispose();
      onListeningChange(false);
      onError('Could not start microphone recorder. Type or use quick phrases below.');
      return null;
    }
  }
}
