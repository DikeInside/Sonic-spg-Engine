import { defineConfig, type Plugin } from 'vite';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  CAMPAIGN_DEV_SAVE_ENDPOINT,
  MAX_DEV_SAVE_BYTES,
  validateCampaignSavePayload,
} from './src/build/campaignDevSave';
import { chunkFor } from './src/build/chunks';
import { buildServiceWorker, offlineManifest } from './src/build/serviceWorker';
import { UNPUBLISHED_ASSETS } from './src/build/unpublishedAssets';

function sizeOf(p: string): number {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce((sum, name) => sum + sizeOf(path.join(p, name)), 0);
}

/**
 * Solo in sviluppo (`npm run dev`): espone `POST /__dev/save-stage` per permettere all'Editor di
 * salvare un Act della campagna direttamente in `web/src/game/levels/<id>.json`.
 * Valida id e contenuto prima di scrivere atomicamente e sopprime l'HMR reload per quel file.
 */
function campaignDevSave(): Plugin {
  const levelsDir = path.resolve(__dirname, 'src/game/levels');
  const recentSaves = new Map<string, number>();

  return {
    name: 'campaign-dev-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(CAMPAIGN_DEV_SAVE_ENDPOINT, (req, res) => {
        const send = (status: number, body: Record<string, unknown>) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') {
          send(405, { ok: false, error: 'Metodo non consentito (atteso POST)' });
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        let aborted = false;
        req.on('data', (chunk: Buffer) => {
          if (aborted) return;
          total += chunk.length;
          if (total > MAX_DEV_SAVE_BYTES) {
            aborted = true;
            res.on('finish', () => req.destroy());
            send(413, { ok: false, error: 'Payload troppo grande' });
            return;
          }
          chunks.push(chunk);
        });
        req.on('end', () => {
          if (aborted) return;
          let parsed: unknown;
          try {
            parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          } catch {
            send(400, { ok: false, error: 'JSON malformato' });
            return;
          }
          const result = validateCampaignSavePayload(parsed);
          if (!result.ok) {
            send(result.status, { ok: false, error: result.error });
            return;
          }
          const target = path.resolve(levelsDir, `${result.id}.json`);
          if (!target.startsWith(levelsDir + path.sep)) {
            send(400, { ok: false, error: 'Percorso non consentito' });
            return;
          }
          let tmp: string | null = null;
          try {
            fs.mkdirSync(levelsDir, { recursive: true });
            tmp = `${target}.tmp-${process.pid}-${Date.now()}`;
            fs.writeFileSync(tmp, result.text, 'utf8');
            recentSaves.set(target, Date.now());
            fs.renameSync(tmp, target);
            tmp = null;
            send(200, {
              ok: true,
              id: result.id,
              file: `web/src/game/levels/${result.id}.json`,
              bytes: Buffer.byteLength(result.text, 'utf8'),
            });
          } catch (err) {
            if (tmp) {
              try {
                fs.unlinkSync(tmp);
              } catch {
                /* ignora errore di pulizia */
              }
            }
            send(500, {
              ok: false,
              error: err instanceof Error ? err.message : 'Errore scrittura file',
            });
          }
        });
      });
    },
    handleHotUpdate({ file }) {
      const normalized = path.resolve(file);
      const savedAt = recentSaves.get(normalized);
      if (savedAt !== undefined && Date.now() - savedAt < 3000) {
        recentSaves.delete(normalized);
        return [];
      }
      return undefined;
    },
  };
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
  plugins: [campaignDevSave(), dropUnpublishedAssets(), offlineServiceWorker()],
  build: {
    rollupOptions: {
      // Due pagine: il gioco e la mappa intera di un Act (map.html, per il level design)
      input: {
        main: path.resolve(__dirname, 'index.html'),
        map: path.resolve(__dirname, 'map.html'),
      },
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
