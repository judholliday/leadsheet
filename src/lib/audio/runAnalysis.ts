import type { AnalysisResult } from './analysis';

/**
 * Run the analyser in a Web Worker so the page stays responsive.
 * Aborting the signal stops the worker and rejects with an AbortError.
 */
export function runAnalysis(
  samples: Float32Array,
  sampleRate: number,
  onProgress: (fraction: number, stage: string) => void,
  signal?: AbortSignal
): Promise<AnalysisResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Analysis cancelled', 'AbortError'));
      return;
    }
    const worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
    signal?.addEventListener(
      'abort',
      () => {
        worker.terminate();
        reject(new DOMException('Analysis cancelled', 'AbortError'));
      },
      { once: true }
    );
    worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'progress') onProgress(msg.fraction, msg.stage);
      else {
        worker.terminate();
        if (msg.type === 'done') resolve(msg.result as AnalysisResult);
        else reject(new Error(msg.message));
      }
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message || 'Analysis failed'));
    };
    const copy = samples.slice();
    worker.postMessage({ samples: copy, sampleRate }, [copy.buffer]);
  });
}
