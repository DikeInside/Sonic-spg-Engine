import { defineConfig, type Plugin } from 'vite';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { chunkFor } from './src/build/chunks';
import { buildServiceWorker, offlineManifest } from './src/build/serviceWorker';
import { UNPUBLISHED_ASSETS } from './src/build/unpublishedAssets';

function sizeOf(p: string): number {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce((sum, name) => sum + sizeOf(path.join(p, name)), 0);
}

/**
 * Vite copia tutta `assets/` in `dist/`: dopo il build togliamo i file che il
 * gioco non carica mai (elenco in src/build/unpublishedAssets.ts). In sviluppo
 * il server continua a servire tutto.
 */
function dropUnpublishedAssets(): Plugin {
  let outDir = '';
  return {
    name: 'drop-unpublished-assets',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      let freed = 0;
      for (const entry of UNPUBLISHED_ASSETS) {
        const target = path.join(outDir, entry);
        if (!target.startsWith(outDir + path.sep) || !fs.existsSync(target)) continue;
        freed += sizeOf(target);
        fs.rmSync(target, { recursive: true, force: true });
      }
      console.log(`[drop-unpublished-assets] tolti ${(freed / 1048576).toFixed(1)} MB di asset non usati da ${path.basename(outDir)}/`);
    },
  };
}

/** Tutti i file sotto `dir`, con percorso relativo e barre normali. */
function listFiles(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...listFiles(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

/**
 * Gioco offline: dopo il build scrive dist/sw.js con l'elenco dei file pubblicati (vedi
 * src/build/serviceWorker.ts). Gli asset non pubblicati non entrano nell'elenco.
 */
function offlineServiceWorker(): Plugin {
  let outDir = '';
  return {
    name: 'offline-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const unpublished = (rel: string) => UNPUBLISHED_ASSETS.some((entry) => (entry.endsWith('/') ? rel.startsWith(entry) : rel === entry));
      const files = listFiles(outDir)
        .filter((rel) => !unpublished(rel) && fs.existsSync(path.join(outDir, rel)))
        .map((rel) => ({ path: rel, hash: crypto.createHash('sha1').update(fs.readFileSync(path.join(outDir, rel))).digest('hex') }));
      const manifest = offlineManifest(files);
      fs.writeFileSync(path.join(outDir, 'sw.js'), buildServiceWorker(manifest));
      console.log(`[offline-service-worker] sw.js: ${manifest.shell.length} file del gioco subito, ${manifest.media.length} file audio in sottofondo`);
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: path.resolve(__dirname, '../assets'),
  plugins: [dropUnpublishedAssets(), offlineServiceWorker()],
  build: {
    rollupOptions: {
      output: {
        // Il motore in un file a parte (src/build/chunks.ts); l'editor si separa da solo (import dinamico in main.ts)
        manualChunks: chunkFor,
      },
    },
  },
  server: {
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, '..')]
    }
  }
});
