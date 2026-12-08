import { defineConfig, type Plugin } from 'vite';
import fs from 'fs';
import path from 'path';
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

export default defineConfig({
  base: './',
  publicDir: path.resolve(__dirname, '../assets'),
  plugins: [dropUnpublishedAssets()],
  server: {
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, '..')]
    }
  }
});
