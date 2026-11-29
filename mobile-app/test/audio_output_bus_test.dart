import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mandli_mobile/core/network/api_client.dart';
import 'package:mandli_mobile/services/voice/audio_output_bus.dart';

class _StubTtsApiClient extends MandliApiClient {
  _StubTtsApiClient()
      : super(
          baseUrlProvider: () => 'http://localhost:8000',
          shopIdProvider: () => 'sandbox-test',
        );

  final List<Completer<TtsSynthResult>> pending = [];

  @override
  Future<TtsSynthResult> synthesizeSpeech(
    String text,
    String language, {
    CancelToken? cancelToken,
  }) async {
    final c = Completer<TtsSynthResult>();
    pending.add(c);
    cancelToken?.whenCancel.then((_) {
      if (!c.isCompleted) {
        c.completeError(DioException.requestCancelled(
          requestOptions: RequestOptions(path: '/api/v1/voice/tts'),
          reason: 'cancelled',
        ));
      }
    });
    return c.future;
  }
}

class _FakeAudioBackend implements AudioTransportBackend {
  final List<String> playedAudioKeys = [];
  final List<String> osSpoken = [];
  int stopCount = 0;

  @override
  void dispose() {}

  @override
  Future<void> playBase64Audio(
    String base64Audio,
    String mimeType,
    String cacheKey,
    void Function() onComplete,
  ) async {
    playedAudioKeys.add(cacheKey);
    onComplete();
  }

  @override
  Future<void> speakOsTts(
    String spokenText,
    String locale,
    void Function() onComplete,
  ) async {
    osSpoken.add('$locale::$spokenText');
    onComplete();
  }

  @override
  Future<void> stopAll() async {
    stopCount += 1;
  }
}

void main() {
  test('Single-speaker sequence lock discards stale overlapping speech', () async {
    final api = _StubTtsApiClient();
    final backend = _FakeAudioBackend();
    final bus = AudioOutputBus(api: api, backend: backend);
    bus.configureCapabilities(
      elevenLabsAvailable: true,
      elevenLabsTeluguAvailable: true,
    );

    final firstFuture = bus.speakSmart(
      'First auto briefing',
      locale: 'hi-IN',
      isOnline: true,
      source: SpeechSource.autoIntention,
    );

    // Yield one microtask so first request reaches synthesizeSpeech
    await Future<void>.delayed(Duration.zero);

    final secondFuture = bus.speakSmart(
      'User pressed Hear Hisaab',
      locale: 'hi-IN',
      isOnline: true,
      source: SpeechSource.user,
    );

    // Complete second request normally, while first was cancelled or superseded
    await Future<void>.delayed(Duration.zero);
    expect(api.pending.length, 2);
    api.pending[1].complete(
      const TtsSynthResult(
        available: true,
        provider: 'elevenlabs',
        audioBase64: 'AAA=',
        mimeType: 'audio/mpeg',
        notice: '',
      ),
    );
    if (!api.pending[0].isCompleted) {
      api.pending[0].complete(
        const TtsSynthResult(
          available: true,
          provider: 'elevenlabs',
          audioBase64: 'BBB=',
          mimeType: 'audio/mpeg',
          notice: '',
        ),
      );
    }

    final res1 = await firstFuture;
    final res2 = await secondFuture;

    expect(res1.spoken, isFalse);
    expect(res1.provider, 'superseded');
    expect(res2.spoken, isTrue);
    expect(backend.playedAudioKeys, ['hi-IN::User pressed Hear Hisaab']);
  });
}
