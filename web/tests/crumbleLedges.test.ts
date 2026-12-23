import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { type CharacterId, Player } from '../src/engine/player';
import { TailsSidekick } from '../src/engine/sidekick';
import { TILE } from '../src/engine/tiles';
import { applyInspectorField, describeSelection, pickDraggableAt } from '../src/game/editorOps';
import { applyEditorTool, EDITOR_TABS } from '../src/game/editorTools';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { eraseObjectsAt } from '../src/game/objectRegistry';
import { LEDGE_ART_DEPTH, LEDGE_MAX_WIDTH, type LedgeStyle } from '../src/game/objectTypes';
import { LEDGE_RESPAWN_FRAMES, LEDGE_SHAKE_FRAMES, LevelObjects, PLANK_WIDTH } from '../src/game/objects';
import { StageSim } from '../src/game/stageSim';
import { stretchSlices } from '../src/gfx/ledgeArt';
import { NO_INPUT, freshState } from './kit';

const T = TILE_SIZE;
const FLOOR_TY = 26;
/** Fondo della fossa: la spiaggia, 6 tile sotto il ponte. */
const BEACH_TY = 32;
const OPTS = { monitorKind: 'ring', zoneProp: 'cactus' } as const;
const RIGHT = { ...NO_INPUT, right: true };

/** Prato con una fossa fra le tile 60 e 69 (fondo a 6 tile) e, sopra, un ponte di assi o una mensola che la copre. */
function pitLevel(style: 'planks' | 'cliff', fromTx = 60, toTx = 70) {
  const level = createBlankCustomLevel();
  level.objects = new LevelObjects();
  for (let tx = fromTx; tx < toTx; tx++) for (let ty = FLOOR_TY; ty < BEACH_TY; ty++) level.terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
  const w = (toTx - fromTx) * T;
  level.objects.addCollapsingLedge(fromTx * T + w / 2, FLOOR_TY * T, w, style);
  return level;
}

function simOn(level: ReturnType<typeof createBlankCustomLevel>, x: number, character: CharacterId = 'sonic') {
  const y = FLOOR_TY * T - 20;
  const player = new Player(x, y, character);
  return new StageSim({ level, player, state: freshState(10, x, y) });
}

const feet = (p: Player) => p.y + p.heightRadius;

describe('Crolli: ponte di assi e mensola di roccia (Milestone 7)', () => {
  it('ponte di assi: chi si ferma su un\'asse la fa cadere dopo 26 fotogrammi e cade; le assi più in là restano', () => {
    const level = pitLevel('planks');
    const bridge = level.objects.collapsingLedges[0];
    expect(bridge.planks.length).toBe(10);
    // fermo al centro della quarta asse
    const sim = simOn(level, 60 * T + 3 * PLANK_WIDTH + 8);
    sim.step(NO_INPUT);
    expect(sim.player.grounded).toBe(true);
    expect(feet(sim.player)).toBeCloseTo(FLOOR_TY * T, 5);
    expect(bridge.planks[3].state).toBe('shaking');
    for (let f = 1; f < LEDGE_SHAKE_FRAMES; f++) sim.step(NO_INPUT);
    expect(bridge.planks[3].state).toBe('collapsed');
    for (let f = 0; f < 20; f++) sim.step(NO_INPUT);
    expect(feet(sim.player)).toBeGreaterThan(FLOOR_TY * T + 16);
    expect(bridge.planks[1].state).toBe('intact');
    expect(bridge.planks[5].state).toBe('intact');
    // atterra sulla spiaggia sotto, vivo
    for (let f = 0; f < 60; f++) sim.step(NO_INPUT);
    expect(sim.player.dead).toBe(false);
    expect(feet(sim.player)).toBeCloseTo(BEACH_TY * T, 5);
  });

  it('le assi tornano dopo 5 secondi, una per una', () => {
    const level = pitLevel('planks');
    const bridge = level.objects.collapsingLedges[0];
    const sim = simOn(level, 60 * T + 8);
    for (let f = 0; f < LEDGE_SHAKE_FRAMES; f++) sim.step(NO_INPUT);
    expect(bridge.planks[0].state).toBe('collapsed');
    for (let f = 1; f < LEDGE_RESPAWN_FRAMES; f++) sim.step(NO_INPUT);
    expect(bridge.planks[0].state).toBe('collapsed');
    sim.step(NO_INPUT);
    expect(bridge.planks[0].state).toBe('intact');
  });

  it.each(['sonic', 'tails', 'knuckles'] as const)('di corsa %s attraversa un ponte di 10 assi senza cadere, e le assi cadono dietro', (who) => {
    const level = pitLevel('planks');
    const bridge = level.objects.collapsingLedges[0];
    const sim = simOn(level, 40 * T, who);
    let lowest = 0;
    for (let f = 0; f < 240 && sim.player.x < 74 * T; f++) {
      sim.step(RIGHT);
      if (sim.player.x > 60 * T && sim.player.x < 70 * T) lowest = Math.max(lowest, feet(sim.player));
    }
    expect(sim.player.x).toBeGreaterThanOrEqual(74 * T);
    expect(lowest).toBeLessThanOrEqual(FLOOR_TY * T + 0.5);
    for (let f = 0; f < LEDGE_SHAKE_FRAMES; f++) sim.step(RIGHT);
    expect(bridge.planks.every((p) => p.state === 'collapsed')).toBe(true);
  });

  it('mensola di roccia: crolla tutta insieme dopo 26 fotogrammi, come la piattaforma di serie, e torna dopo 5 secondi', () => {
    const level = pitLevel('cliff', 60, 66);
    const ledge = level.objects.collapsingLedges[0];
    expect(ledge.planks).toEqual([]);
    const sim = simOn(level, 61 * T);
    sim.step(NO_INPUT);
    expect(ledge.state).toBe('shaking');
    for (let f = 1; f < LEDGE_SHAKE_FRAMES; f++) sim.step(NO_INPUT);
    expect(ledge.state).toBe('collapsed');
    for (let f = 0; f < 80; f++) sim.step(NO_INPUT);
    expect(feet(sim.player)).toBeCloseTo(BEACH_TY * T, 5);
    for (let f = 0; f < LEDGE_RESPAWN_FRAMES; f++) sim.step(NO_INPUT);
    expect(ledge.state).toBe('intact');
  });

  it.each(['planks', 'cliff'] as const)('anche Tails fa crollare %s: fermo sopra, con l\'eroe sul prato accanto, cade sulla spiaggia', (style) => {
    // Fossa e crollo fra le tile 60 e 66; l'eroe sul prato a 67 guarda a destra, così Tails si ferma 28 px dietro di lui,
    // sull'ultima asse (o sul bordo della mensola). L'eroe non tocca il crollo.
    const level = pitLevel(style, 60, 66);
    const cl = level.objects.collapsingLedges[0];
    const x = 67 * T;
    const y = FLOOR_TY * T - 20;
    const player = new Player(x, y, 'sonic');
    const sidekick = new TailsSidekick(x - 4, y);
    const sim = new StageSim({ level, player, sidekick, state: freshState(10, x, y) });
    const tails = sidekick.player;
    // Tails parte 5 px sopra: il primo fotogramma a terra fa tremare il crollo
    for (let f = 0; f < 10 && !tails.grounded; f++) sim.step(NO_INPUT);
    expect(tails.x).toBeGreaterThan(65 * T);
    expect(tails.x).toBeLessThan(66 * T);
    expect(tails.grounded).toBe(true);
    const state = () => (style === 'planks' ? cl.planks[5].state : cl.state);
    expect(state()).toBe('shaking');
    for (let f = 1; f < LEDGE_SHAKE_FRAMES; f++) sim.step(NO_INPUT);
    expect(state()).toBe('collapsed');
    // Tails tocca le due assi sotto i suoi piedi (la quinta e la sesta); le altre restano
    if (style === 'planks') expect(cl.planks.slice(0, 4).every((p) => p.state === 'intact')).toBe(true);
    for (let f = 0; f < 80; f++) sim.step(NO_INPUT);
    expect(feet(tails)).toBeCloseTo(BEACH_TY * T, 5);
    // L'eroe è rimasto fermo sul prato
    expect(player.x).toBe(x);
    expect(feet(player)).toBeCloseTo(FLOOR_TY * T, 5);
  });

  it('lo stile si salva solo se non è quello di serie; uno sconosciuto torna la piastrella', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    level.objects.addCollapsingLedge(400, 300, 64);
    level.objects.addCollapsingLedge(600, 300, 96, 'cliff');
    level.objects.addCollapsingLedge(800, 300, 160, 'planks');
    const json = serializeLevel(level);
    expect(json.collapsingLedges).toEqual([
      { x: 400, y: 300, width: 64 },
      { x: 600, y: 300, width: 96, style: 'cliff' },
      { x: 800, y: 300, width: 160, style: 'planks' },
    ]);
    const raw = JSON.parse(JSON.stringify(json));
    raw.collapsingLedges[0].style = 'lava';
    raw.collapsingLedges[1].style = 7;
    const back = deserializeLevel(sanitizeLevelJSON(raw)!);
    expect(back.objects.collapsingLedges.map((c) => c.style)).toEqual(['floor', 'floor', 'planks']);
    expect(back.objects.collapsingLedges[2].planks.length).toBe(10);
    // un file ostile: ponti e mensole larghissimi restano di 40 tile (un ponte ha al più 40 assi), la piastrella di
    // serie tiene la sua larghezza come prima
    raw.collapsingLedges[0].width = 99999;
    raw.collapsingLedges[1].style = 'cliff';
    raw.collapsingLedges[1].width = 99999;
    raw.collapsingLedges[2].width = 99999;
    const huge = deserializeLevel(sanitizeLevelJSON(raw)!).objects.collapsingLedges;
    expect(huge.map((c) => c.width)).toEqual([4096, LEDGE_MAX_WIDTH, LEDGE_MAX_WIDTH]);
    expect(huge[2].planks.length).toBe(LEDGE_MAX_WIDTH / PLANK_WIDTH);
    // larghezza zero o negativa: un'asse sola
    raw.collapsingLedges[2].width = -50;
    expect(deserializeLevel(sanitizeLevelJSON(raw)!).objects.collapsingLedges[2].planks.length).toBe(1);
  });

  it('nell\'editor: «Mensola» e «Ponte assi» nella scheda GIMMICK, dall\'angolo in alto a sinistra; l\'Inspector cambia aspetto e larghezza', () => {
    const tools = EDITOR_TABS.find((t) => t.id === 'gimmick')!.tools;
    expect(tools).toContain('cliff_ledge');
    expect(tools).toContain('plank_bridge');
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    applyEditorTool('plank_bridge', level, 60, 20, { ...OPTS, size: 14 });
    applyEditorTool('cliff_ledge', level, 90, 20, { ...OPTS, size: 3 });
    const [bridge, ledge] = level.objects.collapsingLedges;
    expect([bridge.style, bridge.x - bridge.width / 2, bridge.y, bridge.planks.length]).toEqual(['planks', 60 * T, 20 * T, 14]);
    expect([ledge.style, ledge.x - ledge.width / 2, ledge.width]).toEqual(['cliff', 90 * T, 3 * T]);
    // il ponte non esce dal bordo destro
    applyEditorTool('plank_bridge', level, level.terrain.width - 3, 20, { ...OPTS, size: 32 });
    expect(level.objects.collapsingLedges[2].planks.length).toBe(3);

    const sel = { type: 'collapsing' as const, index: 1 };
    expect(describeSelection(level, sel)!.fields.map((f) => f.key)).toEqual(['collapseStyle', 'collapseWidth']);
    expect(applyInspectorField(level, sel, 'collapseStyle', 'planks')).toBe(true);
    expect(ledge.planks.length).toBe(3);
    expect(applyInspectorField(level, sel, 'collapseWidth', 100)).toBe(true);
    expect([ledge.width, ledge.planks.length]).toEqual([96, 6]);
    // il bordo sinistro resta sulla griglia quando cambia la larghezza
    expect(ledge.x - ledge.width / 2).toBe(90 * T);
    expect(applyInspectorField(level, sel, 'collapseStyle', 'cliff')).toBe(true);
    expect(ledge.planks).toEqual([]);
    // la piastrella di serie è disegnata larga 64 px: resta fra 32 e 128, come prima
    expect(applyInspectorField(level, sel, 'collapseWidth', LEDGE_MAX_WIDTH)).toBe(true);
    expect(applyInspectorField(level, sel, 'collapseStyle', 'floor')).toBe(true);
    expect([ledge.width, ledge.x - ledge.width / 2]).toEqual([128, 90 * T]);
    const widthField = describeSelection(level, sel)!.fields.find((f) => f.key === 'collapseWidth')!;
    expect([widthField.min, widthField.max]).toEqual([32, 128]);
    expect(applyInspectorField(level, sel, 'collapseWidth', 16)).toBe(true);
    expect(ledge.width).toBe(32);
    // la gomma toglie il ponte intero
    expect(eraseObjectsAt(level.objects, 65 * T, 20 * T)).toBe(1);
    expect(level.objects.collapsingLedges.length).toBe(2);
  });

  it('l\'editor prende e cancella la mensola su tutta l\'altezza del disegno, non solo in cima', () => {
    for (const [style, depth] of Object.entries(LEDGE_ART_DEPTH) as Array<[LedgeStyle, number]>) {
      const at = (dy: number) => {
        const level = createBlankCustomLevel();
        level.objects.addCollapsingLedge(800, 200, 96, style);
        const picked = pickDraggableAt(level, 800, 200 + dy)?.key ?? null;
        return { picked, erased: eraseObjectsAt(level.objects, 800, 200 + dy) };
      };
      expect(at(depth - 2), style).toEqual({ picked: 'collapsingLedges', erased: 1 });
      expect(at(40), style).toEqual({ picked: null, erased: 0 });
    }
  });

  it('la piastrella di serie si disegna larga quanto dice il file: bordi interi, centro ripetuto', () => {
    expect(stretchSlices(64, 64, 16)).toEqual([{ sx: 0, dx: 0, w: 64 }]);
    expect(stretchSlices(32, 64, 16)).toEqual([
      { sx: 0, dx: 0, w: 16 },
      { sx: 48, dx: 16, w: 16 },
    ]);
    for (let width = 32; width <= 128; width += 8) {
      const s = stretchSlices(width, 64, 16);
      // i pezzi si toccano, senza buchi né sovrapposizioni, e restano dentro lo sprite
      let x = 0;
      for (const p of s) {
        expect(p.dx).toBe(x);
        expect(p.w).toBeGreaterThan(0);
        expect(p.sx + p.w).toBeLessThanOrEqual(64);
        x += p.w;
      }
      expect(x).toBe(width);
      expect(s[s.length - 1].sx + s[s.length - 1].w).toBe(64);
    }
  });
});
