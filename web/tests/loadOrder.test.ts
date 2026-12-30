import { afterEach, describe, expect, it, vi } from 'vitest';
import { INTRO_END, INTRO_FLASH, INTRO_TEXT, LOAD_WAIT_MAX, MENU_SPRITES, SPLASH_SPRITES, loadGroups, nextIntroFrame, titleSprites } from '../src/game/loadOrder';
import type { HeroChoice } from '../src/gfx/menuRenderer';

/**
 * La schermata d'apertura si vede intera anche con la rete lenta: le sue immagini arrivano prima delle altre e
 * l'introduzione le aspetta.
 */
// i test girano in Node, ma i tipi del progetto sono quelli del browser
const fs = (await import('node:fs' as string)) as { readFileSync(p: URL, encoding: 'utf-8'): string; statSync(p: URL): { size: number } };
const file = (p: string): URL => new URL(`../../${p}`, import.meta.url);
const manifest = JSON.parse(fs.readFileSync(file('assets/orbinaut/manifest.json'), 'utf-8')) as Record<string, { file: string }>;
const HEROES: HeroChoice[] = ['sonic_tails', 'sonic', 'tails', 'knuckles'];

describe('Ordine di caricamento delle immagini', () => {
  it('le immagini aspettate esistono tutte: un nome sbagliato terrebbe fermo il gioco dieci secondi', () => {
    for (const name of [...MENU_SPRITES, ...SPLASH_SPRITES, ...HEROES.flatMap(titleSprites)]) expect(manifest[name], name).toBeDefined();
  });

  it('i gruppi contengono ogni immagine una volta sola, prima quelle dell\'apertura', () => {
    const names = Object.keys(manifest);
    const groups = loadGroups(names, [titleSprites('knuckles'), MENU_SPRITES]);
    expect(groups).toHaveLength(3);
    expect(groups[0]).toEqual(titleSprites('knuckles'));
    expect([...groups.flat()].sort()).toEqual([...names].sort());
    // L'apertura pesa poco: è questo che la fa arrivare subito
    const size = groups[0].reduce((sum, n) => sum + fs.statSync(file(`assets${manifest[n].file}`)).size, 0);
    expect(size).toBeLessThan(60_000);
  });

  it('l\'introduzione aspetta le lettere, poi la schermata d\'apertura, e dopo dieci secondi va avanti comunque', () => {
    const play = (splashAt: number, titleAt: number) => {
      const seen: number[] = [];
      for (let t = 0, frame = 0, waited = 0; frame < INTRO_END; t++) {
        const next = nextIntroFrame(frame, t >= splashAt, t >= titleAt, waited);
        if (next === frame) waited++;
        frame = next;
        seen.push(frame);
      }
      return seen;
    };
    expect(play(0, 0)).toHaveLength(INTRO_END);
    const slow = play(90, 400);
    expect(slow.indexOf(INTRO_TEXT)).toBeGreaterThanOrEqual(90);
    expect(slow.indexOf(INTRO_FLASH)).toBeGreaterThanOrEqual(400);
    expect(play(Infinity, Infinity).length).toBeLessThanOrEqual(LOAD_WAIT_MAX + INTRO_END + 1);
  });

  it('la pagina chiede le immagini più grandi dell\'apertura insieme al codice, e sono quelle giuste', () => {
    const html = fs.readFileSync(file('web/index.html'), 'utf-8');
    const early = [...html.matchAll(/rel="preload" href="([^"]+)"/g)].map((m) => m[1]);
    expect(early).toContain('/orbinaut/manifest.json');
    const title = titleSprites('sonic_tails').map((n) => manifest[n].file);
    for (const png of early.filter((f) => f.endsWith('.png'))) expect(title).toContain(png);
  });
});

describe('L\'atlante scarica a gruppi', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('il secondo gruppo parte quando il primo è arrivato, e un\'immagine persa non ferma le altre', async () => {
    const asked: FakeImage[] = [];
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      url = '';
      set src(u: string) {
        this.url = u;
        asked.push(this);
      }
    }
    const meta = (file: string) => ({ file, width: 1, height: 1, xorigin: 0, yorigin: 0, frameCount: 1 });
    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal('fetch', async () => ({ json: async () => ({ mondo: meta('mondo.png'), titolo: meta('titolo.png'), emblema: meta('emblema.png') }) }));
    vi.doMock('../src/gfx/foundryArt', () => ({ registerFoundryArt: () => {} }));
    vi.doMock('../src/gfx/zoneArt', () => ({ registerZoneArt: () => {} }));
    vi.doMock('../src/gfx/springArt', () => ({ registerSpringArt: () => {} }));
    const { SpriteAtlas } = await import('../src/gfx/pixelAtlas');
    const atlas = new SpriteAtlas([['titolo', 'emblema']]);
    const wait = () => new Promise((done) => setTimeout(done, 0));
    await wait();
    expect(asked.map((i) => i.url)).toEqual(['./titolo.png', './emblema.png'].map((u) => expect.stringContaining(u.slice(2))));
    let first = false;
    void atlas.firstSettled.then(() => (first = true));
    asked[0].onload!();
    await wait();
    expect(first).toBe(false);
    expect(atlas.progress(['titolo', 'emblema'])).toBe(0.5);
    asked[1].onerror!();
    await wait();
    expect(first).toBe(true);
    expect(atlas.progress(['titolo', 'emblema'])).toBe(1);
    expect(asked).toHaveLength(3);
    expect(atlas.ready).toBe(false);
    asked[2].onload!();
    await atlas.settled;
    expect(atlas.ready).toBe(true);
    expect(atlas.get('titolo')).toBeDefined();
    expect(atlas.get('emblema')).toBeUndefined();
  });
});
