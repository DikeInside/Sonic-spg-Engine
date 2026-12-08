/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { UNPUBLISHED_ASSETS, isUnpublishedAsset } from '../src/build/unpublishedAssets';

// Testo di tutto ciò che può nominare un asset: codice del gioco, pagina,
// manifest della web app e manifest degli sprite.
const sources = import.meta.glob(
  [
    '../src/**/*.ts',
    '!../src/build/unpublishedAssets.ts',
    '../index.html',
    '../../assets/**/*.json',
    '../../assets/*.webmanifest',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const assetFiles = Object.keys(import.meta.glob('../../assets/**/*')).map((k) =>
  k.replace(/^\.\.\/\.\.\/assets\//, ''),
);

const ASSET_REF = /["'`]\/?((?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:png|jpe?g|wav|ogg|mp3|json|webmanifest))\b/g;

function referencedAssets(): Map<string, string> {
  const refs = new Map<string, string>();
  for (const [file, text] of Object.entries(sources)) {
    for (const m of text.matchAll(ASSET_REF)) {
      const rel = m[1];
      if (assetFiles.includes(rel) || rel.includes('/')) refs.set(rel, file);
    }
  }
  return refs;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

describe('asset pubblicati', () => {
  it('trova gli asset e il codice da controllare', () => {
    expect(assetFiles.length).toBeGreaterThan(50);
    expect(Object.keys(sources).some((k) => k.endsWith('/audio.ts'))).toBe(true);
    expect(Object.keys(sources).some((k) => k.endsWith('orbinaut/manifest.json'))).toBe(true);
  });

  it('ogni voce esclusa esiste ancora in assets/', () => {
    for (const entry of UNPUBLISHED_ASSETS) {
      const exists = entry.endsWith('/')
        ? assetFiles.some((f) => f.startsWith(entry))
        : assetFiles.includes(entry);
      expect(exists, entry).toBe(true);
    }
  });

  it('nessuna voce esclusa è nominata dal gioco', () => {
    for (const entry of UNPUBLISHED_ASSETS) {
      const re = new RegExp(`(^|[^A-Za-z0-9_])${escapeRe(entry)}`);
      const hits = Object.entries(sources)
        .filter(([, text]) => re.test(text))
        .map(([file]) => file);
      expect(hits, entry).toEqual([]);
    }
  });

  it('ogni asset nominato dal gioco esiste e viene pubblicato', () => {
    const refs = referencedAssets();
    expect(refs.size).toBeGreaterThan(40);
    for (const [rel, file] of refs) {
      expect(assetFiles.includes(rel), `${rel} (in ${file})`).toBe(true);
      expect(isUnpublishedAsset(rel), `${rel} (in ${file})`).toBe(false);
    }
  });

  it('riconosce cartelle e file esclusi', () => {
    expect(isUnpublishedAsset('raw/neon_bg_raw.jpg')).toBe(true);
    expect(isUnpublishedAsset('/sfx/jump.wav')).toBe(true);
    expect(isUnpublishedAsset('music\\boss_fm.wav')).toBe(true);
    expect(isUnpublishedAsset('music/marble_ruins_fm.ogg')).toBe(false);
    expect(isUnpublishedAsset('orbinaut_audio/snd_jump.ogg')).toBe(false);
    expect(isUnpublishedAsset('rawfile.png')).toBe(false);
  });
});
