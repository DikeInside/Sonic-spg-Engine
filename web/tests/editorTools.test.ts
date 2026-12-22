import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { TILE } from '../src/engine/tiles';
import { playtestStartLevel, standingSpotNear, validateEditorPlacement } from '../src/game/editor';
import { selectionBounds } from '../src/game/editorOps';
import {
  DEFAULT_BRUSH,
  EDITOR_TABS,
  type EditorBrush,
  type EditorToolId,
  applyEditorTool,
  curveCorner,
  eraseTerrainAt,
  editorTool,
  editorToolIds,
  shapeBox,
} from '../src/game/editorTools';
import { createBlankCustomLevel, serializeLevel } from '../src/game/levelSerializer';
import { type RunStart, runStart, StageSim } from '../src/game/stageSim';
import { NO_INPUT } from './kit';

const T = TILE_SIZE;
/** Il pavimento del livello vuoto: la tile 26 è la superficie. */
const FLOOR_TY = 26;
/** Fotogrammi in cui il cartello del titolo blocca i comandi (main.ts: da 130 a 95). */
const TITLE_LOCK_FRAMES = 35;
const OPTS = { monitorKind: 'ring', zoneProp: 'cactus' } as const;

/** Posa uno strumento come fa l'editor: prima il controllo (che fa scendere sul pavimento), poi la tabella. */
function place(id: EditorToolId, tx: number, ty: number) {
  const level = createBlankCustomLevel();
  const before = JSON.stringify(serializeLevel(level));
  const check = validateEditorPlacement(level, id, tx, ty);
  const out = check.valid ? applyEditorTool(id, level, check.tx, check.ty, OPTS) : null;
  return { level, check, out, changed: JSON.stringify(serializeLevel(level)) !== before };
}

describe('Editor: strumenti descritti in una tabella (Milestone 8, punto 9)', () => {
  it('ogni pulsante delle schede ha la sua voce nella tabella, e ogni voce sta in una scheda', () => {
    const inTabs = new Set(EDITOR_TABS.flatMap((t) => t.tools));
    for (const id of inTabs) expect(editorTool(id), id).not.toBeNull();
    for (const id of editorToolIds()) if (id !== 'select') expect(inTabs.has(id), id).toBe(true);
    // nessun doppione dentro una scheda
    for (const t of EDITOR_TABS) expect(new Set(t.tools).size, t.id).toBe(t.tools.length);
  });

  it.each(editorToolIds().filter((id) => editorTool(id)!.place))('%s: posato in un punto valido cambia il livello', (id) => {
    const spec = editorTool(id)!;
    // in aria a mezza altezza, a terra due tile sopra il pavimento (lo strumento scende), i pennelli sul pavimento
    const ty = spec.anchor === 'ground' ? FLOOR_TY - 3 : spec.anchor === 'air' ? FLOOR_TY - 6 : FLOOR_TY - 1;
    const r = place(id, 60, ty);
    expect(r.check.valid, r.check.reason).toBe(true);
    expect(r.changed).toBe(true);
    if (spec.anchor === 'ground') expect(r.check.ty, 'sceso sul pavimento').toBe(FLOOR_TY - 1);
    // l'oggetto da aprire nell'Inspector esiste e ha una cornice
    if (r.out!.selection) expect(selectionBounds(r.level, r.out!.selection)).not.toBeNull();
  });

  it('gli oggetti a terra salgono al più di 4 tile; più in alto serve un pavimento', () => {
    expect(place('spring_up', 60, FLOOR_TY - 5).check.valid).toBe(true);
    const high = place('spring_up', 60, FLOOR_TY - 6);
    expect(high.check.valid).toBe(false);
    expect(high.check.reason).toBe('SERVE UN PAVIMENTO SOTTO!');
  });

  it('gli oggetti alti chiedono una tile libera sopra, quelli bassi no', () => {
    const level = createBlankCustomLevel();
    level.terrain.setTile(60, FLOOR_TY - 2, TILE.DIRT_FULL, 'solid');
    expect(validateEditorPlacement(level, 'monitor', 60, FLOOR_TY - 1).reason).toBe('SPAZIO INSUFFICIENTE IN ALTEZZA');
    expect(validateEditorPlacement(level, 'spring_up', 60, FLOOR_TY - 1).valid).toBe(true);
  });

  it('dentro il terreno vanno solo i pennelli, la gomma e le zone di sfondo', () => {
    for (const id of ['grass', 'dirt', 'erase', 'loop360', 'speed_tube', 'waterfall', 'lavafall'] as EditorToolId[]) {
      expect(place(id, 60, FLOOR_TY + 2).check.valid, id).toBe(true);
    }
    for (const id of ['ring', 'motobug', 'monitor', 'bumper', 'boss_wrecker'] as EditorToolId[]) {
      expect(place(id, 60, FLOOR_TY + 2).check.reason, id).toBe('TERRENO SOLIDO! PIAZZA IN SUPERFICIE');
    }
  });

  it('si dipingono trascinando i pennelli del terreno, gli anelli e la gomma', () => {
    const paint = editorToolIds().filter((id) => editorTool(id)!.paint);
    expect(paint.sort()).toEqual(
      ['dirt', 'erase', 'grass', 'platform', 'ring', 'slope14_down', 'slope14_up', 'slope26_down', 'slope26_up', 'slope45_down', 'slope45_up'].sort()
    );
  });

  it('le pose che contano: posizioni e valori come prima della tabella', () => {
    const m = place('motobug', 60, FLOOR_TY - 1).level.objects.enemies.at(-1)!;
    expect([m.x, m.y, m.vx, m.patrolRange]).toEqual([60 * T + 8, FLOOR_TY * T - 14, -1, 48]);
    const n = place('newtron', 60, FLOOR_TY - 1).level.objects.enemies.at(-1)!;
    expect([n.y, n.cloakAlpha]).toEqual([FLOOR_TY * T - 19, 0.25]);
    const c = place('chopper', 60, FLOOR_TY - 6).level.objects.enemies.at(-1)!;
    expect([c.y, c.vy]).toEqual([(FLOOR_TY - 5) * T, -7]);
    const s = place('spawn', 60, FLOOR_TY - 1).level;
    expect([s.spawnX, s.spawnY]).toEqual([60 * T + 8, FLOOR_TY * T - 22]);
    const slope = place('slope26_up', 60, FLOOR_TY - 1).level.terrain;
    expect([slope.solid[(FLOOR_TY - 1) * slope.width + 60], slope.solid[(FLOOR_TY - 1) * slope.width + 61]]).toEqual([TILE.SLOPE_26_UP_A, TILE.SLOPE_26_UP_B]);
    const loop = place('loop360', 60, FLOOR_TY - 1).level;
    expect(loop.loops?.at(-1)).toEqual({ centerTx: 60, bottomFloorTy: FLOOR_TY - 1, radiusTiles: 8 });
    // il monitor prende il potere scelto
    const level = createBlankCustomLevel();
    applyEditorTool('monitor', level, 60, FLOOR_TY - 1, { monitorKind: 'shoes', zoneProp: 'cactus' });
    expect(level.objects.monitors.at(-1)!.kind).toBe('shoes');
  });

  it('il cartello non si sposta se cade dal boss; il boss annuncia la sua arena', () => {
    const level = createBlankCustomLevel();
    const boss = applyEditorTool('boss_wrecker', level, 120, FLOOR_TY - 1, OPTS);
    expect(boss.toast).toMatch(/^BOSS .*ARENA/);
    expect(boss.selection).toEqual({ type: 'boss', index: 0 });
    level.objects.boss!.dropSignpostOnDefeat = true;
    const sign = applyEditorTool('signpost', level, 30, FLOOR_TY - 1, OPTS);
    expect(sign.toast).toBe('IL CARTELLO CADE DAL BOSS: CAMBIA FINALE NELL\'INSPECTOR');
  });
});

describe('Editor: pennello, misure e forme del terreno (Milestone 8, punto 9)', () => {
  const tileAt = (level: ReturnType<typeof createBlankCustomLevel>, tx: number, ty: number, layer: 'solid' | 'planeA' = 'solid') =>
    level.terrain[layer][ty * level.terrain.width + tx];
  const brush = (b: Partial<EditorBrush>): EditorBrush => ({ ...DEFAULT_BRUSH, ...b });

  it('la pendenza a 14° posa 4 tile; capovolta in orizzontale scende, nell\'ordine giusto', () => {
    const level = createBlankCustomLevel();
    applyEditorTool('slope14_up', level, 60, FLOOR_TY - 1, OPTS);
    expect([60, 61, 62, 63].map((x) => tileAt(level, x, FLOOR_TY - 1))).toEqual([
      TILE.SLOPE_14_UP_1,
      TILE.SLOPE_14_UP_2,
      TILE.SLOPE_14_UP_3,
      TILE.SLOPE_14_UP_4,
    ]);
    const down = createBlankCustomLevel();
    applyEditorTool('slope14_up', down, 60, FLOOR_TY - 1, { ...OPTS, brush: brush({ flipH: true }) });
    // l'altezza delle colonne scende da sinistra a destra, senza gradini fra le tile
    const h = [60, 61, 62, 63].map((x) => down.terrain.registry.get(tileAt(down, x, FLOOR_TY - 1)).heightFromBottom);
    const cols = h.flatMap((a) => Array.from(a));
    for (let i = 1; i < cols.length; i++) expect(cols[i]).toBeLessThanOrEqual(cols[i - 1]);
    expect(cols[0]).toBe(16);
  });

  it('capovolta in verticale una pendenza diventa un soffitto in pendenza, riempito fino al terreno sopra', () => {
    const level = createBlankCustomLevel();
    for (let x = 55; x < 70; x++) level.terrain.setTile(x, 10, TILE.DIRT_FULL, 'solid');
    applyEditorTool('slope45_up', level, 60, 14, { ...OPTS, brush: brush({ flipV: true }) });
    expect(level.terrain.getTileDefAt(60, 14, 0).angle).toBe(96);
    expect([11, 12, 13].map((y) => tileAt(level, 60, y))).toEqual([TILE.DIRT_FULL, TILE.DIRT_FULL, TILE.DIRT_FULL]);
    // sotto il soffitto resta vuoto
    expect(tileAt(level, 60, 15)).toBe(TILE.EMPTY);
  });

  it('sullo strato A il pennello non tocca il terreno pieno', () => {
    const level = createBlankCustomLevel();
    applyEditorTool('grass', level, 60, 10, { ...OPTS, brush: brush({ layer: 'planeA' }) });
    expect(tileAt(level, 60, 10, 'planeA')).toBe(TILE.GRASS_FLAT);
    expect(tileAt(level, 60, 10)).toBe(TILE.EMPTY);
    expect(tileAt(level, 60, 11)).toBe(TILE.EMPTY);
  });

  it('gli strumenti senza pennello ignorano strato e capovolgimenti', () => {
    const level = createBlankCustomLevel();
    applyEditorTool('loop360', level, 60, FLOOR_TY, { ...OPTS, brush: brush({ layer: 'planeB', flipV: true }) });
    expect(tileAt(level, 60, FLOOR_TY)).toBe(TILE.GRASS_FLAT);
  });

  it('ogni misura iniziale sta fra le misure dello strumento', () => {
    for (const id of editorToolIds()) {
      const s = editorTool(id)!.sizes;
      if (s) expect(s.values, id).toContain(s.initial);
    }
  });

  it('il loop prende il raggio scelto; a 8 resta il loop di prima', () => {
    const level = createBlankCustomLevel();
    const out = applyEditorTool('loop360', level, 60, FLOOR_TY, { ...OPTS, size: 12 });
    expect(level.loops!.at(-1)).toEqual({ centerTx: 60, bottomFloorTy: FLOOR_TY, radiusTiles: 12 });
    expect(out.toast).toBe('LOOP 360° STAMPATO (RAGGIO 12 TILE)');
    // il pavimento sotto copre il loop più largo
    expect(tileAt(level, 60 - 14, FLOOR_TY)).toBe(TILE.GRASS_FLAT);
    expect(applyEditorTool('loop360', createBlankCustomLevel(), 60, FLOOR_TY, OPTS).toast).toBe('LOOP 360° STAMPATO!');
  });

  it.each(['curve_concave', 'curve_convex', 'quarter_pipe', 'half_pipe', 'launch_ramp'] as EditorToolId[])(
    '%s: le tile nuove stanno tutte nel riquadro dell\'anteprima, nei due versi',
    (id) => {
      for (const flipH of [false, true]) {
        const level = createBlankCustomLevel();
        const before = Uint16Array.from(level.terrain.solid);
        const check = validateEditorPlacement(level, id, 60, FLOOR_TY - 1);
        expect(check.valid, check.reason).toBe(true);
        const size = editorTool(id)!.sizes!.initial;
        applyEditorTool(id, level, check.tx, check.ty, { ...OPTS, brush: brush({ flipH }), size });
        const box = shapeBox(id, check.tx, check.ty, size, brush({ flipH }))!;
        let changed = 0;
        for (let i = 0; i < before.length; i++) {
          if (before[i] === level.terrain.solid[i]) continue;
          changed++;
          const x = i % level.terrain.width;
          const y = Math.floor(i / level.terrain.width);
          expect(x >= box.tx && x < box.tx + box.w && y >= box.ty && y < box.ty + box.h, `${id} ${flipH}: ${x},${y} fuori da ${JSON.stringify(box)}`).toBe(true);
        }
        expect(changed, id).toBeGreaterThan(0);
      }
    }
  );

  it('le curve si girano con i capovolgimenti: di serie in basso a destra', () => {
    expect(curveCorner(false, DEFAULT_BRUSH)).toBe('concave_br');
    expect(curveCorner(false, brush({ flipH: true }))).toBe('concave_bl');
    expect(curveCorner(true, brush({ flipV: true }))).toBe('convex_tr');
    expect(curveCorner(true, brush({ flipH: true, flipV: true }))).toBe('convex_tl');
  });

  it('il cambio di strato si posa a mano, si salva e si capovolge', () => {
    const level = createBlankCustomLevel();
    applyEditorTool('plane_switch', level, 60, FLOOR_TY - 1, OPTS);
    applyEditorTool('plane_switch', level, 80, FLOOR_TY - 1, { ...OPTS, brush: brush({ flipH: true }) });
    const sw = level.terrain.getManualSwitchers();
    expect(sw.map((s) => [s.x, s.targetLayerRight, s.targetLayerLeft])).toEqual([
      [60 * T, 1, 0],
      [80 * T, 0, 1],
    ]);
    expect(serializeLevel(level).switchers).toHaveLength(2);
  });
});

describe('Editor: gomma e playtest da un punto', () => {
  const T = TILE_SIZE;

  it('la gomma toglie la tile sullo strato del pennello; se lì è vuoto, quella piena', () => {
    const level = createBlankCustomLevel();
    level.terrain.setTile(60, 10, TILE.GRASS_FLAT, 'planeA');
    level.terrain.setTile(60, 10, TILE.DIRT_FULL, 'solid');
    expect(eraseTerrainAt(level, 60, 10, 60 * T, 10 * T, 'planeA').tile).toBe('planeA');
    expect(level.terrain.planeA[10 * level.terrain.width + 60]).toBe(TILE.EMPTY);
    expect(level.terrain.solid[10 * level.terrain.width + 60]).toBe(TILE.DIRT_FULL);
    // strato A ormai vuoto: la gomma prende il terreno pieno, anche se il pennello è rimasto su A
    expect(eraseTerrainAt(level, 60, 10, 60 * T, 10 * T, 'planeA').tile).toBe('solid');
    expect(level.terrain.solid[10 * level.terrain.width + 60]).toBe(TILE.EMPTY);
    expect(eraseTerrainAt(level, 60, 10, 60 * T, 10 * T, 'fg').tile).toBeNull();
  });

  it('la gomma toglie i cambi di strato posati a mano, non quelli dei loop', () => {
    const level = createBlankCustomLevel();
    applyEditorTool('loop360', level, 60, FLOOR_TY, OPTS);
    const fromLoops = level.terrain.switchers.filter((s) => s.fromLoop).length;
    expect(fromLoops).toBeGreaterThan(0);
    applyEditorTool('plane_switch', level, 90, FLOOR_TY - 1, OPTS);
    expect(eraseTerrainAt(level, 90, FLOOR_TY - 2, 90 * T + 4, (FLOOR_TY - 2) * T, 'solid').switchers).toBe(1);
    expect(level.terrain.getManualSwitchers()).toHaveLength(0);
    for (const sw of level.terrain.switchers.filter((s) => s.fromLoop)) {
      eraseTerrainAt(level, Math.floor(sw.x / T), Math.floor(sw.y / T), sw.x + 1, sw.y + 1, 'solid');
    }
    expect(level.terrain.switchers.filter((s) => s.fromLoop)).toHaveLength(fromLoops);
  });

  it('playtest da un punto: una copia con la partenza in piedi sul pavimento; il livello non cambia', () => {
    const level = createBlankCustomLevel();
    const spawn = { x: level.spawnX, y: level.spawnY };
    const out = playtestStartLevel(level, 80, FLOOR_TY - 3, false);
    if ('error' in out) throw new Error(out.error);
    expect(out.level).not.toBe(level);
    expect(out.level.spawnX).toBe(80 * T + 8);
    expect(out.level.spawnY).toBe(FLOOR_TY * T - 22);
    expect({ x: level.spawnX, y: level.spawnY }).toEqual(spawn);
  });

  it('col cursore dentro il terreno si parte dalla superficie sopra, in aria dal pavimento sotto; nel vuoto no', () => {
    const level = createBlankCustomLevel();
    expect(standingSpotNear(level, 80, FLOOR_TY + 2)).toMatchObject({ valid: true, ty: FLOOR_TY - 1 });
    expect(standingSpotNear(level, 80, FLOOR_TY + 12)).toMatchObject({ valid: true, ty: FLOOR_TY - 1 });
    expect(standingSpotNear(level, 80, 3)).toMatchObject({ valid: true, ty: FLOOR_TY - 1 });
    for (let ty = 0; ty < level.terrain.height; ty++) level.terrain.setTile(80, ty, TILE.EMPTY, 'solid');
    const out = playtestStartLevel(level, 80, 10, false);
    expect('error' in out && out.error).toMatch(/^PLAYTEST DA QUI: /);
  });

  it('dall\'ultimo segnapunti prima del cursore', () => {
    const level = createBlankCustomLevel();
    level.objects.checkpoints.length = 0;
    expect(playtestStartLevel(level, 80, 20, true)).toEqual({ error: 'NESSUN SEGNAPUNTI PRIMA DEL CURSORE' });
    level.objects.checkpoints.push({ x: 40 * T, y: FLOOR_TY * T, activated: false }, { x: 70 * T, y: FLOOR_TY * T, activated: false }, { x: 120 * T, y: FLOOR_TY * T, activated: false });
    const out = playtestStartLevel(level, 80, 20, true);
    if ('error' in out) throw new Error(out.error);
    expect([out.level.spawnX, out.level.spawnY]).toEqual([70 * T, FLOOR_TY * T - 22]);
  });

  it.each([0, 1, 2, 4])('partendo a %i tile da un nemico non si muore e si ha il tempo di muoversi', (dist) => {
    /** Fermi dove si parte, con i comandi bloccati dal cartello come nel gioco: quando arriva il primo colpo. */
    const firstHit = (start: RunStart) => {
      const level = createBlankCustomLevel();
      applyEditorTool('motobug', level, 80 + dist, FLOOR_TY - 1, OPTS);
      const out = playtestStartLevel(level, 80, FLOOR_TY - 1, false);
      if ('error' in out) throw new Error(out.error);
      const sim = StageSim.start(out.level, { character: 'sonic' });
      sim.respawn(start.rings, start.invulnFrames);
      for (let f = 0; f < 400; f++) {
        sim.step(NO_INPUT, f < TITLE_LOCK_FRAMES);
        if (sim.player.dead || sim.player.hurt) return { frame: f, dead: sim.player.dead };
      }
      throw new Error('il nemico non ha mai toccato l\'eroe');
    };
    // Come una partita vera: il primo contatto uccide, e da vicino prima ancora che i comandi si sblocchino
    const plain = firstHit(runStart({}));
    expect(plain.dead).toBe(true);
    if (dist <= 2) expect(plain.frame).toBeLessThan(TITLE_LOCK_FRAMES);
    // Dal cursore: almeno un secondo di comandi liberi prima del primo colpo, e il colpo costa gli anelli
    const fromPoint = firstHit(runStart({ fromPoint: true }));
    expect(fromPoint.dead).toBe(false);
    expect(fromPoint.frame).toBeGreaterThanOrEqual(TITLE_LOCK_FRAMES + 60);
  });
});
