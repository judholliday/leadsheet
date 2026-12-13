/// <reference lib="webworker" />
import { analyzeAudio } from './analysis';

export interface WorkerRequest {
  samples: Float32Array;
  sampleRate: number;
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  try {
    const result = analyzeAudio(e.data.samples, e.data.sampleRate, {
      onProgress: (fraction, stage) => self.postMessage({ type: 'progress', fraction, stage }),
    });
    self.postMessage({ type: 'done', result });
  } catch (err) {
    self.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
