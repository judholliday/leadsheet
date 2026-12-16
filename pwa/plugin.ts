import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { OutputChunk } from 'rollup';
import type { Plugin } from 'vite';

/** Public files kept for offline use (icons for the home screen). */
const PUBLIC_FILES = ['manifest.webmanifest', 'favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];

/**
 * Write sw.js into the build with the files the app needs to start: the entry
 * script, everything it imports up front, and their CSS. Parts loaded later
 * (PDF export, chord detection) are kept by the service worker when first used.
 */
export function serviceWorker(): Plugin {
  return {
    name: 'leadsheet-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((f): f is OutputChunk => f.type === 'chunk');
      const byName = new Map(chunks.map((c) => [c.fileName, c]));
      const files = new Set<string>();
      const visit = (chunk: OutputChunk | undefined) => {
        if (!chunk || files.has(chunk.fileName)) return;
        files.add(chunk.fileName);
        const css = (chunk as OutputChunk & { viteMetadata?: { importedCss: Set<string> } }).viteMetadata?.importedCss;
        css?.forEach((f) => files.add(f));
        chunk.imports.forEach((f) => visit(byName.get(f)));
      };
      chunks.filter((c) => c.isEntry).forEach(visit);
      const precache = [...files, ...PUBLIC_FILES].sort();
      const version = createHash('sha256').update(precache.join('\n')).digest('hex').slice(0, 10);
      const source = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(precache));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
