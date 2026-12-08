import { defineConfig, type Plugin } from 'vite';
import path from 'path';
import fs from 'fs';

/**
 * `assets/` is the public dir, so Vite copies all of it into `dist/`.
 * `assets/raw/` only holds source images for the scripts in `tools/`:
 * the game never loads them, so they are removed from the build.
 */
function excludeRawAssets(): Plugin {
  let outDir = '';
  return {
    name: 'exclude-raw-assets',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      fs.rmSync(path.join(outDir, 'raw'), { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: path.resolve(__dirname, '../assets'),
  plugins: [excludeRawAssets()],
  server: {
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, '..')]
    }
  }
});
