import { mandliApi } from "../api/client";
import { playPromptBeep } from "./Earcons";

export interface CloudRecordingSession {
  stop: () => void;
}

/**
 * Shared cloud audio recorder using MediaRecorder -> /api/v1/voice/transcribe
 * (ElevenLabs Scribe / Groq Whisper) for both Voice Counter and Voice Desk.
 */
export function startCloudAudioRecording(
  language: string,
  callbacks: {
    onListeningChange: (listening: boolean) => void;
    onProcessingStart: () => void;
    onTranscript: (text: string) => Promise<void> | void;
    onError: (message: string) => void;
  }
): Promise<CloudRecordingSession | null> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    callbacks.onError("Microphone recording unavailable. Type or use sample phrases below.");
    return Promise.resolve(null);
  }

  return navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((stream) => {
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        callbacks.onListeningChange(false);
        const blob = new Blob(chunks, { type: "audio/webm" });
        callbacks.onProcessingStart();
        try {
          const res = await mandliApi.transcribeAudio(blob, language);
          if (res.available && res.transcript) {
            await callbacks.onTranscript(res.transcript);
          } else {
            callbacks.onError(res.notice || "Could not transcribe audio. Try typing below.");
          }
        } catch {
          callbacks.onError("Could not transcribe audio. Try speaking again or typing below.");
        }
      };

      callbacks.onListeningChange(true);
      playPromptBeep();
      recorder.start();

      return {
        stop: () => {
          if (recorder.state === "recording") {
            recorder.stop();
          }
        },
      };
    })
    .catch(() => {
      callbacks.onListeningChange(false);
      callbacks.onError("Microphone permission denied. Tap a quick phrase or type below.");
      return null;
    });
}
