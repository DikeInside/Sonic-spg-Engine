import { describe, expect, it } from 'vitest';
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../src/engine/constants';
import { TILE } from '../src/engine/tiles';
import { EDITOR_ZOOMS, botPath, designKeyOf, jumpArcs, screenToWorld, viewSize, zoomAround } from '../src/game/editorPreview';
import { createBlankCustomLevel, serializeLevel } from '../src/game/levelSerializer';

const T = TILE_SIZE;
const FLOOR_Y = 26 * T;

describe('Editor: zoom della vista (Milestone 8, punto 9)', () => {
  it('a 50% e a 25% si vedono 4 e 16 schermate', () => {
    expect(EDITOR_ZOOMS).toEqual([1, 0.5, 0.25]);
    expect(viewSize(0.5)).toEqual({ w: SCREEN_WIDTH * 2, h: SCREEN_HEIGHT * 2 });
    expect(viewSize(0.25)).toEqual({ w: SCREEN_WIDTH * 4, h: SCREEN_HEIGHT * 4 });
  });

  it('il punto sotto il cursore segue lo zoom', () => {
    expect(screenToWorld(100, 50, 1000, 200, 1)).toEqual({ wx: 1100, wy: 250 });
    expect(screenToWorld(100, 50, 1000, 200, 0.25)).toEqual({ wx: 1400, wy: 400 });
  });

  it('cambiando zoom il centro della vista resta dov\'era', () => {
    const center = (camX: number, camY: number, z: 1 | 0.5 | 0.25) => screenToWorld(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2, camX, camY, z);
    const c = zoomAround(1000, 300, 1, 0.25);
    expect(center(c.camX, c.camY, 0.25)).toEqual(center(1000, 300, 1));
    const back = zoomAround(c.camX, c.camY, 0.25, 1);
    expect(back).toEqual({ camX: 1000, camY: 300 });
  });
});

describe('Editor: traiettorie di salto disegnate', () => {
  it('su un pavimento piano: quattro salti, tutti atterrano; da fermi si sale di circa 96 px (SPG)', () => {
    const level = createBlankCustomLevel();
    const arcs = jumpArcs(level, 60 * T + 8, FLOOR_Y - 40);
    expect(arcs.map((a) => a.speed)).toEqual([0, 4, 8, 12]);
    for (const a of arcs) expect(a.landed, `${a.speed}`).toBe(true);
    const still = arcs[0].points;
    const apex = Math.min(...still.map((p) => p.y));
    expect(still[0].y - apex).toBeGreaterThan(90);
    expect(still[0].y - apex).toBeLessThan(100);
    // più veloci, più lontani; anche da fermi si va avanti, perché in aria si tiene la direzione
    const reach = arcs.map((a) => a.points[a.points.length - 1].x - a.points[0].x);
    expect(reach[0]).toBeGreaterThan(0);
    for (let i = 1; i < reach.length; i++) expect(reach[i]).toBeGreaterThan(reach[i - 1]);
  });

  it('verso sinistra si salta a sinistra; un muro ferma la traiettoria', () => {
    const level = createBlankCustomLevel();
    const left = jumpArcs(level, 60 * T + 8, FLOOR_Y - 40, 'sonic', -1);
    expect(left[3].points[left[3].points.length - 1].x).toBeLessThan(left[3].points[0].x - 100);
    for (let ty = 0; ty < 26; ty++) level.terrain.setTile(66, ty, TILE.DIRT_FULL, 'solid');
    const walled = jumpArcs(level, 60 * T + 8, FLOOR_Y - 40);
    for (const a of walled) for (const p of a.points) expect(p.x).toBeLessThan(66 * T);
  });

  it('nel vuoto, senza pavimento sotto, nessuna traiettoria', () => {
    const level = createBlankCustomLevel();
    for (let tx = 55; tx <= 65; tx++) for (let ty = 0; ty < level.terrain.height; ty++) level.terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
    expect(jumpArcs(level, 60 * T + 8, 100)).toEqual([]);
  });
});

describe('Editor: attraversamento automatico con la strada percorsa', () => {
  it('su un livello vuoto arriva in fondo, senza blocchi; il livello dell\'editor non cambia', () => {
    const level = createBlankCustomLevel();
    const before = JSON.stringify(serializeLevel(level));
    const path = botPath(level);
    expect(path.reached).toBe(true);
    expect(path.stalls).toEqual([]);
    expect(path.deaths).toEqual([]);
    expect(path.points.length).toBeGreaterThan(10);
    expect(path.points[path.points.length - 1].x).toBeGreaterThan(path.points[0].x + 1000);
    expect(JSON.stringify(serializeLevel(level))).toBe(before);
  });

  it('contro un muro troppo alto si blocca, riprova e salta avanti: lo dice', () => {
    const level = createBlankCustomLevel();
    for (let ty = 0; ty < 26; ty++) level.terrain.setTile(40, ty, TILE.DIRT_FULL, 'solid');
    const path = botPath(level, 'sonic', 3000);
    expect(path.stalls.length).toBeGreaterThanOrEqual(8);
    expect(path.warps).toBeGreaterThan(0);
    for (const s of path.stalls) expect(s).toBeLessThan(40 * T);
  });
});

describe('Editor: traiettorie dal punto sotto il cursore', () => {
  it('partendo come il punto di partenza (pavimento - 22) i salti atterrano', () => {
    const level = createBlankCustomLevel();
    const arcs = jumpArcs(level, 60 * T + 8, FLOOR_Y - 22);
    expect(arcs).toHaveLength(4);
    for (const a of arcs) expect(a.landed).toBe(true);
  });
});

describe('Editor: tasti di progetto su tastiere diverse', () => {
  it('+ e - fanno lo zoom e [ ] cambiano misura, anche dove stanno su altri tasti', () => {
    // tastiera americana
    expect(designKeyOf('Equal', '=')).toBe('Equal');
    expect(designKeyOf('Minus', '-')).toBe('Minus');
    expect(designKeyOf('BracketLeft', '[')).toBe('BracketLeft');
    // tastiera italiana: + sta sul tasto di ], - su quello di /, [ e ] con AltGr
    expect(designKeyOf('BracketRight', '+')).toBe('Equal');
    expect(designKeyOf('Slash', '-')).toBe('Minus');
    expect(designKeyOf('BracketLeft', 'è')).toBeNull();
    expect(designKeyOf('BracketLeft', '[')).toBe('BracketLeft');
    expect(designKeyOf('BracketRight', ']')).toBe('BracketRight');
    expect(designKeyOf('NumpadAdd', '+')).toBe('Equal');
    expect(designKeyOf('KeyT', 't')).toBe('KeyT');
    expect(designKeyOf('KeyG', 'g')).toBeNull();
  });
});
