/**
 * Browser helpers: decode an audio file/recording, and make the mono 22.05 kHz
 * copy the analyser wants.
 */
import { ANALYSIS_SAMPLE_RATE } from './analysis';

let sharedContext: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!sharedContext) sharedContext = new AudioContext();
  return sharedContext;
}

/** Longest stretch we analyse; long files are cut to this. */
export const MAX_ANALYSIS_SECONDS = 8 * 60;

export async function decodeAudio(data: Blob): Promise<AudioBuffer> {
  const bytes = await data.arrayBuffer();
  try {
    return await getAudioContext().decodeAudioData(bytes);
  } catch {
    throw new Error(
      "Couldn't read that file as audio. Try an MP3, M4A, WAV or a phone video (MP4/MOV)."
    );
  }
}

/** Mono, resampled to the analysis rate, capped at MAX_ANALYSIS_SECONDS. */
export async function toAnalysisSamples(buffer: AudioBuffer): Promise<Float32Array> {
  const seconds = Math.min(buffer.duration, MAX_ANALYSIS_SECONDS);
  const length = Math.ceil(seconds * ANALYSIS_SAMPLE_RATE);
  const offline = new OfflineAudioContext(1, length, ANALYSIS_SAMPLE_RATE);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination); // multi-channel is down-mixed to mono
  src.start();
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0).slice();
}

export function samplesToBuffer(samples: Float32Array, sampleRate: number): AudioBuffer {
  const buffer = getAudioContext().createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  return buffer;
}

/** Microphone recording with the voice-call processing turned off (it mangles music). */
export interface Recording {
  stop: () => Promise<Blob>;
  cancel: () => void;
  /** Current input level 0..1, for a meter. */
  level: () => number;
}

export async function startRecording(): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser cannot record audio.');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch {
    throw new Error('Microphone access was blocked. Allow the microphone for this page and try again.');
  }
  const ctx = getAudioContext();
  await ctx.resume();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  const source = ctx.createMediaStreamSource(stream);
  source.connect(analyser);
  const data = new Float32Array(analyser.fftSize);

  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  recorder.start(250);

  const cleanup = () => {
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  };

  return {
    level: () => {
      analyser.getFloatTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
      return Math.min(1, peak);
    },
    stop: () =>
      new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          cleanup();
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
        };
        recorder.stop();
      }),
    cancel: () => {
      recorder.onstop = null;
      if (recorder.state !== 'inactive') recorder.stop();
      cleanup();
    },
  };
}
