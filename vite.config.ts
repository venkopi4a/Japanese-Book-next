import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import type { Plugin } from 'vite';

const hash = (data: string | Uint8Array) => createHash('sha1').update(data).digest('hex').slice(0, 10);

/** Writes sw.js from src/worker/offline.js: it stores the app so it opens offline, and swaps whole versions on update. */
function offlineWorker(): Plugin {
  let base = '/';
  return {
    name: 'jb-offline-worker',
    apply: 'build',
    enforce: 'post', // after Vite has written index.html, so the version covers it too
    configResolved(c) { base = c.base; },
    generateBundle(_o, bundle) {
      const built = Object.values(bundle);
      const entry = built.find((f) => f.type === 'chunk' && f.isEntry)?.fileName;
      if (!entry || !bundle['index.html']) this.error('The offline worker needs index.html and the start script.');
      const extras = ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'favicon-32.png', 'art-banner.jpg'];
      // the app's own voice recordings: names stay the same when a word is recorded again, so changes are seen by content
      const audio = Object.fromEntries((existsSync('public/audio') ? readdirSync('public/audio') : []).filter((f) => f.endsWith('.m4a')).sort()
        .map((f) => [`audio/${f}`, hash(readFileSync(`public/audio/${f}`))]));
      const worker = readFileSync('src/worker/offline.js', 'utf8');
      // the version changes with any content, not only with file names
      const version = hash([worker, JSON.stringify(audio), ...built.map((f) => f.fileName + hash(f.type === 'chunk' ? f.code : f.source)).sort(), ...extras.map((f) => hash(readFileSync(`public/${f}`)))].join('|'));
      const build = {
        // Caches are shared by every site on the same address, so the worker only ever touches caches that start with its own prefix.
        prefix: 'jb-' + base.replace(/[^a-z0-9]+/gi, '-'), version, entry,
        shell: [...built.map((f) => f.fileName).filter((f) => f !== 'index.html'), ...extras], audio, voice: (JSON.parse(readFileSync('src/data/voice.json', 'utf8')) as { v: number }).v,
        // At the final switch-over, VITE_LEGACY_CACHES (comma-separated prefixes) lets the live build retire the old app's cache on purpose.
        legacy: (process.env.VITE_LEGACY_CACHES ?? '').split(',').filter(Boolean),
      };
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker.replace('__BUILD__', () => JSON.stringify(build)) });
    },
  };
}

// The base path must match the address the app is published at,
// for example /Japanese-Book-next/ for a preview or /Japanese-Book/ for the live site.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  build: { assetsDir: '', chunkSizeWarningLimit: 3000 }, // every built file sits in one flat folder, so uploads on the GitHub website are simple
  plugins: [preact(), offlineWorker()],
  test: { environment: 'node', setupFiles: ['tests/setup.ts'] },
});
