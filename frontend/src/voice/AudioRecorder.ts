import { mandliApi } from "../api/client";
import { playPromptBeep } from "./Earcons";

export interface CloudRecordingSession {
  /** Stop recording and send captured audio to /api/v1/voice/transcribe */
  stop: () => void;
  /** Cancel recording immediately and discard buffer without transcribing */
  cancel: () => void;
}

const VAD_SAMPLE_INTERVAL_MS = 80;
const VAD_BEEP_GRACE_MS = 280;
const VAD_SILENCE_STOP_MS = 1200;
const VAD_NO_SPEECH_TIMEOUT_MS = 8500;
const VAD_MAX_UTTERANCE_MS = 22000;

/**
 * Shared cloud audio recorder using MediaRecorder + Web Audio VAD (silence auto-stop)
 * -> /api/v1/voice/transcribe (ElevenLabs Scribe / Groq Whisper).
 */
function pickRecNotice(language: string, en: string, hi: string, te: string): string {
  if (language.startsWith("te")) return te;
  if (language.startsWith("hi")) return hi;
  return en;
}

export function startCloudAudioRecording(
  language: string,
  callbacks: {
    onListeningChange: (listening: boolean) => void;
    onProcessingStart: () => void;
    onTranscript: (text: string) => Promise<void> | void;
    onNoSpeech?: () => void;
    onError: (message: string) => void;
  }
): Promise<CloudRecordingSession | null> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    callbacks.onError(
      pickRecNotice(
        language,
        "Microphone recording unavailable. Type or use sample phrases below.",
        "माइक रिकॉर्डिंग उपलब्ध नहीं है। नीचे टाइप करें या उदाहरण चुनें।",
        "మైక్ రికార్డింగ్ అందుబాటులో లేదు. కింద టైప్ చేయండి లేదా ఉదాహరణ నొక్కండి."
      )
    );
    return Promise.resolve(null);
  }

  return navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((stream) => {
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      let cancelled = false;
      let noSpeechTimedOut = false;
      let vadTimer: number | null = null;
      let audioCtx: AudioContext | null = null;

      const cleanupMonitoring = () => {
        if (vadTimer !== null && typeof window !== "undefined") {
          window.clearInterval(vadTimer);
          vadTimer = null;
        }
        if (audioCtx) {
          audioCtx.close().catch(() => {});
          audioCtx = null;
        }
        stream.getTracks().forEach((track) => track.stop());
      };

      const stopRecorder = (discard: boolean, timedOut = false) => {
        if (discard) cancelled = true;
        if (timedOut) noSpeechTimedOut = true;
        if (recorder.state === "recording") {
          recorder.stop();
        } else {
          cleanupMonitoring();
        }
      };

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        cleanupMonitoring();
        callbacks.onListeningChange(false);

        if (noSpeechTimedOut) {
          if (callbacks.onNoSpeech) {
            callbacks.onNoSpeech();
          } else {
            callbacks.onError(
              pickRecNotice(
                language,
                "No speech detected — tap the mic and speak clearly.",
                "कोई आवाज़ नहीं सुनी — माइक दबाकर साफ बोलें।",
                "మాట వినిపించలేదు — మైక్ నొక్కి స్పష్టంగా మాట్లాడండి."
              )
            );
          }
          return;
        }

        if (cancelled || chunks.length === 0) {
          return;
        }

        const blob = new Blob(chunks, { type: "audio/webm" });
        callbacks.onProcessingStart();
        try {
          const res = await mandliApi.transcribeAudio(blob, language);
          if (res.available && res.transcript) {
            await callbacks.onTranscript(res.transcript);
          } else if (res.available && !res.transcript && callbacks.onNoSpeech) {
            callbacks.onNoSpeech();
          } else {
            callbacks.onError(
              res.notice ||
                pickRecNotice(
                  language,
                  "Could not transcribe audio. Try typing below.",
                  "आवाज़ समझ नहीं आई। कृपया नीचे टाइप करें।",
                  "మాట స్పష్టంగా అర్థం కాలేదు. కింద టైప్ చేయగలరు."
                )
            );
          }
        } catch {
          callbacks.onError(
            pickRecNotice(
              language,
              "Could not transcribe audio. Try speaking again or typing below.",
              "आवाज़ नहीं पढ़ सके। फिर से बोलें या नीचे टाइप करें।",
              "ఆడియో అర్థం కాలేదు. మళ్ళీ చెప్పండి లేదా కింద టైప్ చేయండి."
            )
          );
        }
      };

      // Attach Web Audio RMS VAD so cloud recording stops hands-free when speaker pauses
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);
          const buf = new Uint8Array(analyser.fftSize);

          const startedAt = Date.now();
          let speechStarted = false;
          let lastSpeechAt = startedAt;
          let noiseSamples = 0;
          let noiseSum = 0;

          vadTimer = window.setInterval(() => {
            if (recorder.state !== "recording") return;
            const now = Date.now();
            const elapsed = now - startedAt;
            if (elapsed < VAD_BEEP_GRACE_MS) return;

            analyser.getByteTimeDomainData(buf);
            let sumSq = 0;
            for (let i = 0; i < buf.length; i += 1) {
              const v = (buf[i] - 128) / 128;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / buf.length);

            if (!speechStarted && noiseSamples < 6) {
              noiseSamples += 1;
              noiseSum += rms;
            }
            const avgNoise = noiseSamples > 0 ? noiseSum / noiseSamples : 0.01;
            const threshold = Math.max(0.022, Math.min(0.06, avgNoise * 2.2));

            if (rms >= threshold) {
              speechStarted = true;
              lastSpeechAt = now;
            } else if (speechStarted && now - lastSpeechAt >= VAD_SILENCE_STOP_MS) {
              stopRecorder(false);
            } else if (!speechStarted && elapsed >= VAD_NO_SPEECH_TIMEOUT_MS) {
              stopRecorder(true, true);
            } else if (elapsed >= VAD_MAX_UTTERANCE_MS) {
              stopRecorder(!speechStarted, !speechStarted);
            }
          }, VAD_SAMPLE_INTERVAL_MS);
        }
      } catch {
        // Fallback safely to manual Stop/Close button if AudioContext is unavailable
      }

      callbacks.onListeningChange(true);
      playPromptBeep();
      recorder.start();

      return {
        stop: () => stopRecorder(false),
        cancel: () => stopRecorder(true),
      };
    })
    .catch(() => {
      callbacks.onListeningChange(false);
      callbacks.onError(
        pickRecNotice(
          language,
          "Microphone permission denied. Tap a quick phrase or type below.",
          "माइक की अनुमति नहीं मिली। नीचे टाइप करें या उदाहरण चुनें।",
          "మైక్ అనుమతి లేదు. కింద టైప్ చేయండి లేదా ఉదాహరణ నొక్కండి."
        )
      );
      return null;
    });
}
