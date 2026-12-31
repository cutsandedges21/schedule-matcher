/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The screenshot reader's code, under /reader next to its word data
 * (public/reader). Left alone, tesseract.js fetches both from jsDelivr, so a
 * library's server would see every student who adds a screenshot, and could
 * change what runs on their schedule. From here, nobody else is involved.
 *
 * Three cores, because the browser picks the fastest one it can run.
 */
function readerFiles(): Plugin {
  const files = new Map(
    [
      'tesseract.js/dist/worker.min.js',
      'tesseract.js-core/tesseract-core-lstm.wasm.js',
      'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
      'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
    ].map((file) => [path.basename(file), path.resolve(__dirname, 'node_modules', file)])
  );
  return {
    name: 'reader-files',
    configureServer(server) {
      server.middlewares.use('/reader', (req, res, next) => {
        const file = files.get(path.basename((req.url ?? '').split('?')[0]));
        if (!file) return next();
        res.setHeader('Content-Type', 'text/javascript');
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [name, file] of files) this.emitFile({ type: 'asset', fileName: `reader/${name}`, source: readFileSync(file) });
    },
  };
}

export default defineConfig({
  plugins: [react(), readerFiles()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  build: {
    // Client errors (src/lib/errorLog.ts) are useless without this: a
    // minified stack is "a1b2c3.js:1:4821", not a component name and line.
    // Safe here specifically — this is a client-side PWA with no secrets in
    // the bundle (VITE_SUPABASE_URL/ANON_KEY are meant to be public) — so
    // publishing source via sourcemaps costs nothing an attacker didn't
    // already have from reading the shipped JS. An app with client-side
    // secrets would need a different answer (upload-and-strip via a CI step).
    sourcemap: true,
  },
  test: {
    environment: 'node',
    // supabase/tests/db runs every migration in PGlite (in-process Postgres)
    // and tests RLS and the RPCs as a signed-in student. See its harness.ts.
    include: ['src/**/__tests__/**/*.test.{ts,tsx}', 'supabase/tests/db/**/*.test.ts'],
  },
});
