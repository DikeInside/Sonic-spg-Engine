import type { SonicLevelJSON } from './levelSerializer';
import type { LevelObjects } from './objects';
import type { SpringDir } from './objectTypes';
import { getBadnikPlugin, getGimmickPlugin, type MirrorAxis, type PluginConfigField, type PluginMirrorFn, type PluginPlacement } from './plugins';
import { BACK_WALL_HANDLE, CAMERA_ZONE_HANDLE, CAMERA_ZONE_MIN_H, CAMERA_ZONE_MIN_W, LEDGE_ART_DEPTH, ledgeStyle } from './objectTypes';

/**
 * Registro unico degli oggetti dei livelli (Milestone 8, punto 10). Per ogni elenco del livello (`rings`, `springs`…)
 * dice in un posto solo come si salva nel file, come si ricarica, quali campi ne danno la posizione, cosa prende la
 * gomma dell'editor e come si specchia in un blocco. Lo usano il salvataggio (`levelSerializer.ts`), la validazione dei livelli condivisi
 * (`levelValidation.ts`), il ridimensionamento della mappa (`levelShare.ts`), la copia di zone (`editorRegion.ts`), la
 * selezione (`editorOps.ts`) e la gomma (`editor.ts`).
 *
 * Aggiungere un oggetto: il tipo e il comportamento in `objectTypes.ts` / `objects.ts`, la forma nel file in
 * `SonicLevelJSON`, una voce qui, il disegno nel renderer e lo strumento in `editorTools.ts`. L'ordine di questo elenco
 * è l'ordine delle chiavi nei file dei livelli: le voci nuove vanno in fondo, prima di `scenery`.
 */

/** Elenchi di oggetti di un livello: stessa chiave in `LevelObjects` e nel file. */
export type ObjectListKey =
  | 'rings'
  | 'springs'
  | 'dashPads'
  | 'spikes'
  | 'monitors'
  | 'checkpoints'
  | 'bumpers'
  | 'pushBlocks'
  | 'rocks'
  | 'breakableWalls'
  | 'bridges'
  | 'movingPlatforms'
  | 'collapsingLedges'
  | 'swingingPlatforms'
  | 'speedTubes'
  | 'giantRings'
  | 'airBubblers'
  | 'conveyors'
  | 'flameJets'
  | 'iceSheets'
  | 'vines'
  | 'quicksands'
  | 'neonPlatforms'
  | 'gravityZones'
  | 'enemies'
  | 'pluginBadniks'
  | 'pluginGimmicks'
  | 'scenery'
  | 'cameraZones'
  | 'backWalls';

type JsonItem<K extends ObjectListKey> = NonNullable<SonicLevelJSON[K]>[number];
type GameItem<K extends ObjectListKey> = LevelObjects[K][number];

/** Cornice nel mondo, in px. */
export interface ObjectBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ObjectKindSpec<K extends ObjectListKey = ObjectListKey> {
  list: K;
  /** Campi del file con la posizione: x e, se c'è, y. Validazione, ridimensionamento e copia di zone li usano. */
  pos: readonly [string] | readonly [string, string];
  /** Dall'oggetto del gioco alla voce del file; null = non si salva (anelli sparsi dopo un colpo). */
  save: (o: GameItem<K>) => JsonItem<K> | null;
  /** Dalla voce del file (già validata) all'oggetto del gioco. */
  load: (objects: LevelObjects, j: JsonItem<K>) => void;
  /** La gomma dell'editor, cliccando in (wx, wy), toglie questo oggetto? */
  erase: (o: GameItem<K>, wx: number, wy: number) => boolean;
  /**
   * La voce del file vista allo specchio in un riquadro largo (asse `'h'`) o alto (`'v'`) `size` px, con la posizione
   * relativa al riquadro. null = così girato non funziona (un monitor a testa in giù): il blocco si posa senza.
   */
  mirror: (o: JsonItem<K>, axis: MirrorAxis, size: number) => JsonItem<K> | null;
  /** Cornice per trascinarlo nell'editor, per gli oggetti senza Inspector (gli altri la prendono da `editorOps`). */
  bounds?: (o: GameItem<K>) => ObjectBounds;
  /** Elenco nuovo: vuoto non si scrive nel file (così i livelli salvati prima restano identici). */
  optional?: boolean;
  /** Sta dietro il terreno: la gomma lo toglie solo con un clic che non ha tolto terreno. */
  behindTerrain?: boolean;
}

const kind = <K extends ObjectListKey>(spec: ObjectKindSpec<K>): ObjectKindSpec<K> => spec;
const round = Math.round;
const near = (x: number, y: number, wx: number, wy: number, r: number) => Math.hypot(x - wx, y - wy) <= r;
/** Numero nei limiti, o il valore di serie se manca o non è un numero. */
const num = (v: unknown, fallback: number, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
/** Contatore di un ciclo di 120 fotogrammi (bolle d'aria). */
const cycle120 = (t: unknown) => (typeof t === 'number' && Number.isFinite(t) ? ((Math.floor(t) % 120) + 120) % 120 : 0);
const ERASE_R = 20;

type AtPoint = { x: number; y: number };
/** Specchiatura di chi poggia sul pavimento: cambia lato, ma a testa in giù non funziona. */
const standing = <T extends { x: number }>(o: T, axis: MirrorAxis, size: number): T | null => (axis === 'h' ? { ...o, x: size - o.x } : null);
/** Specchiatura di chi sta sospeso, centrato sul suo punto. */
const floating = <T extends AtPoint>(o: T, axis: MirrorAxis, size: number): T =>
  axis === 'h' ? { ...o, x: size - o.x } : { ...o, y: size - o.y };
/** Specchiatura di un muro alto `height` che sale dal suo punto: capovolto chiude lo stesso passaggio. */
const upright = <T extends AtPoint>(o: T, axis: MirrorAxis, size: number, height: number): T =>
  axis === 'h' ? { ...o, x: size - o.x } : { ...o, y: size - o.y + height };
/** Specchiatura di un rettangolo dato dall'angolo in alto a sinistra. */
const boxed = <T extends AtPoint & { w: number; h: number }>(o: T, axis: MirrorAxis, size: number): T =>
  axis === 'h' ? { ...o, x: size - o.x - o.w } : { ...o, y: size - o.y - o.h };
/** Chi oscilla come un pendolo, visto allo specchio: è mezzo giro più avanti. Appeso al soffitto, non si capovolge. */
const hanging = <T extends { pivotX: number; phase: number }>(o: T, axis: MirrorAxis, size: number): T | null =>
  axis === 'h' ? { ...o, pivotX: size - o.pivotX, phase: halfTurn(o.phase) } : null;
/** Mezzo giro più avanti, fra 0 e 2π, senza code di decimali nel file. */
const halfTurn = (phase: number) => Math.round((((phase || 0) + Math.PI) % (Math.PI * 2)) * 1e4) / 1e4;
/** Un verso o una velocità dall'altra parte (mai -0). */
const opposite = <N extends number>(v: N): N => (0 - v) as N;
const MIRROR_SPRING: Record<SpringDir, SpringDir> = { up: 'up', right: 'left', left: 'right', up_right: 'up_left', up_left: 'up_right' };
/** Il verso di una molla letto da un file: uno che non esiste diventa `up`. */
const springDir = (raw: unknown): SpringDir => (typeof raw === 'string' && Object.hasOwn(MIRROR_SPRING, raw) ? (raw as SpringDir) : 'up');
/** Nemici che volano: gli unici che hanno senso anche in un blocco capovolto. */
const FLYING_ENEMIES: ReadonlySet<string> = new Set(['buzzbomber', 'sol']);

type PluginItem = { kind: string; x: number; y: number; config?: Record<string, number> };
/** Oggetto di un plugin: la posizione la cambia il registro, i parametri li sa il plugin (`mirror`). */
function mirrorPlugin(
  o: PluginItem,
  axis: MirrorAxis,
  size: number,
  plugin: { placement?: PluginPlacement; config?: PluginConfigField[]; mirror?: PluginMirrorFn } | undefined
): PluginItem | null {
  const at = floating(o, axis, size);
  if (!plugin?.mirror) return axis === 'h' || plugin?.placement === 'air' ? at : null;
  try {
    const full = { ...Object.fromEntries((plugin.config ?? []).map((f) => [f.key, f.default])), ...o.config };
    const change = plugin.mirror(full, axis);
    if (!change) return null;
    const out = { ...at, x: at.x + (change.dx ?? 0), y: at.y + (change.dy ?? 0), config: { ...o.config, ...change.config } };
    return [out.x, out.y, ...Object.values(out.config)].every(Number.isFinite) ? out : null;
  } catch {
    return null; // un plugin che sbaglia non ferma l'editor: il suo oggetto resta fuori
  }
}

/** Tutti gli elenchi, nell'ordine del file. */
export const OBJECT_KINDS = [
  kind({
    list: 'rings',
    pos: ['x', 'y'],
    save: (r) => (r.scattered ? null : { x: round(r.x), y: round(r.y) }),
    load: (o, j) => o.addRing(j.x, j.y),
    mirror: floating,
    erase: (r, wx, wy) => near(r.x, r.y, wx, wy, ERASE_R),
    bounds: (p) => ({ x: p.x - 10, y: p.y - 10, w: 20, h: 20 }),
  }),
  kind({
    list: 'springs',
    pos: ['x', 'y'],
    save: (s) => ({ x: round(s.x), y: round(s.y), dir: s.dir, color: s.color }),
    load: (o, j) => o.springs.push({ x: j.x, y: j.y, dir: springDir(j.dir), color: j.color, animTimer: 0 }),
    mirror: (s, axis, size) => {
      if (axis === 'h') return { ...s, x: size - s.x, dir: MIRROR_SPRING[springDir(s.dir)] };
      // Una molla di lato è alta 32 px; una che spinge in su non ha un verso capovolto
      return s.dir === 'right' || s.dir === 'left' ? upright(s, axis, size, 32) : null;
    },
    erase: (s, wx, wy) => near(s.x, s.y - 12, wx, wy, ERASE_R),
  }),
  kind({
    list: 'dashPads',
    pos: ['x', 'y'],
    save: (d) => ({ x: round(d.x), y: round(d.y), dir: d.dir }),
    load: (o, j) => o.dashPads.push({ x: j.x, y: j.y, dir: j.dir, cooldown: 0 }),
    mirror: (d, axis, size) => (axis === 'h' ? { ...d, x: size - d.x, dir: opposite(d.dir) } : null),
    erase: (d, wx, wy) => near(d.x, d.y - 6, wx, wy, ERASE_R + 4),
  }),
  kind({
    list: 'spikes',
    pos: ['x', 'y'],
    save: (s) => ({ x: round(s.x), y: round(s.y) }),
    load: (o, j) => o.spikes.push({ x: j.x, y: j.y }),
    mirror: standing,
    erase: (s, wx, wy) => near(s.x, s.y - 16, wx, wy, ERASE_R),
    bounds: (p) => ({ x: p.x - 16, y: p.y - 32, w: 32, h: 32 }),
  }),
  kind({
    list: 'monitors',
    pos: ['x', 'y'],
    save: (m) => ({ x: round(m.x), y: round(m.y), kind: m.kind }),
    load: (o, j) => o.monitors.push({ x: j.x, y: j.y, kind: j.kind, broken: false }),
    mirror: standing,
    erase: (m, wx, wy) => near(m.x, m.y - 15, wx, wy, ERASE_R),
  }),
  kind({
    list: 'checkpoints',
    pos: ['x', 'y'],
    save: (c) => ({ x: round(c.x), y: round(c.y) }),
    load: (o, j) => o.checkpoints.push({ x: j.x, y: j.y, activated: false }),
    mirror: standing,
    erase: (c, wx, wy) => near(c.x, c.y - 24, wx, wy, ERASE_R + 6),
    bounds: (p) => ({ x: p.x - 10, y: p.y - 48, w: 20, h: 48 }),
  }),
  kind({
    list: 'bumpers',
    pos: ['x', 'y'],
    save: (b) => ({ x: round(b.x), y: round(b.y) }),
    load: (o, j) => o.addBumper(j.x, j.y),
    mirror: floating,
    erase: (b, wx, wy) => near(b.x, b.y, wx, wy, ERASE_R + 2),
    bounds: (p) => ({ x: p.x - 16, y: p.y - 16, w: 32, h: 32 }),
  }),
  kind({
    list: 'pushBlocks',
    pos: ['x', 'y'],
    save: (p) => ({ x: round(p.x), y: round(p.y) }),
    load: (o, j) => o.addPushBlock(j.x, j.y),
    mirror: standing,
    erase: (p, wx, wy) => near(p.x, p.y - 16, wx, wy, ERASE_R + 4),
    bounds: (p) => ({ x: p.x - 16, y: p.y - 32, w: 32, h: 32 }),
  }),
  kind({
    list: 'rocks',
    pos: ['x', 'y'],
    save: (r) => ({ x: round(r.x), y: round(r.y) }),
    load: (o, j) => o.rocks.push({ x: j.x, y: j.y }),
    mirror: standing,
    erase: (r, wx, wy) => near(r.x, r.y - 14, wx, wy, ERASE_R + 4),
    bounds: (p) => ({ x: p.x - 16, y: p.y - 30, w: 32, h: 30 }),
  }),
  kind({
    list: 'breakableWalls',
    pos: ['x', 'y'],
    save: (w) => ({ x: round(w.x), y: round(w.y) }),
    load: (o, j) => o.breakableWalls.push({ x: j.x, y: j.y, broken: false }),
    mirror: (w, axis, size) => upright(w, axis, size, 64),
    erase: (w, wx, wy) => near(w.x, w.y - 32, wx, wy, ERASE_R + 12),
    bounds: (p) => ({ x: p.x - 16, y: p.y - 64, w: 32, h: 64 }),
  }),
  kind({
    list: 'bridges',
    pos: ['x', 'y'],
    save: (b) => ({ x: round(b.x), y: round(b.y), logCount: b.logCount }),
    load: (o, j) => o.addBridge(j.x, j.y, j.logCount),
    mirror: (b, axis, size) => (axis === 'h' ? { ...b, x: size - b.x - b.logCount * 16 } : null),
    erase: (b, wx, wy) => wx >= b.x - 4 && wx <= b.x + b.logCount * 16 + 4 && Math.abs(wy - b.y) < 18,
  }),
  kind({
    list: 'movingPlatforms',
    pos: ['baseX', 'baseY'],
    save: (mp) => ({ baseX: round(mp.baseX), baseY: round(mp.baseY), ampX: mp.ampX, ampY: mp.ampY, speed: mp.speed, phase: mp.phase }),
    load: (o, j) =>
      o.movingPlatforms.push({ x: j.baseX, y: j.baseY, baseX: j.baseX, baseY: j.baseY, ampX: j.ampX, ampY: j.ampY, speed: j.speed, phase: j.phase }),
    mirror: (mp, axis, size) => {
      const at = axis === 'h' ? { ...mp, baseX: size - mp.baseX } : { ...mp, baseY: size - mp.baseY };
      const [along, across] = axis === 'h' ? [mp.ampX, mp.ampY] : [mp.ampY, mp.ampX];
      if (along === 0) return at;
      // Va avanti e indietro: basta partire mezzo giro dopo. Se invece gira in tondo, allo specchio gira al contrario
      if (across === 0) return { ...at, phase: halfTurn(mp.phase) };
      return { ...at, phase: axis === 'h' ? opposite(mp.phase) : Math.PI - mp.phase, speed: opposite(mp.speed) };
    },
    erase: (mp, wx, wy) => Math.abs(mp.baseX - wx) < 34 && Math.abs(mp.baseY - wy) < 14,
  }),
  kind({
    list: 'collapsingLedges',
    pos: ['x', 'y'],
    // Lo stile si scrive solo se non è quello di serie: i livelli di prima si salvano uguali
    save: (cl) => ({ x: round(cl.x), y: round(cl.y), width: cl.width, ...(cl.style !== 'floor' ? { style: cl.style } : {}) }),
    load: (o, j) => {
      o.addCollapsingLedge(j.x, j.y, j.width, ledgeStyle(j.style));
    },
    mirror: standing,
    erase: (cl, wx, wy) => Math.abs(cl.x - wx) < cl.width / 2 + 4 && wy - cl.y > -20 && wy - cl.y < Math.max(20, LEDGE_ART_DEPTH[cl.style]),
  }),
  kind({
    list: 'swingingPlatforms',
    pos: ['pivotX', 'pivotY'],
    save: (sw) => ({
      pivotX: round(sw.pivotX),
      pivotY: round(sw.pivotY),
      chainLinks: sw.chainLinks,
      maxAngle: sw.maxAngle,
      speed: sw.speed,
      phase: sw.phase,
    }),
    load: (o, j) => o.addSwingingPlatform(j.pivotX, j.pivotY, j.chainLinks, j.maxAngle, j.speed, j.phase),
    mirror: hanging,
    erase: (sw, wx, wy) => near(sw.pivotX, sw.pivotY, wx, wy, 22) || near(sw.x, sw.y, wx, wy, 26),
  }),
  kind({
    list: 'speedTubes',
    pos: ['x', 'y'],
    save: (tb) => ({ ...tb }),
    load: (o, j) => o.speedTubes.push({ ...j }),
    mirror: (tb, axis, size) => ({ ...floating(tb, axis, size), exitDir: axis === 'h' ? opposite(tb.exitDir) : tb.exitDir }),
    erase: (tb, wx, wy) => Math.abs(tb.x - wx) < tb.w / 2 && Math.abs(tb.y - wy) < tb.h / 2,
  }),
  kind({
    list: 'giantRings',
    pos: ['x', 'y'],
    save: (gr) => ({ x: round(gr.x), y: round(gr.y) }),
    load: (o, j) => o.giantRings.push({ x: j.x, y: j.y, collected: false, flashTimer: 0 }),
    mirror: floating,
    erase: (g, wx, wy) => near(g.x, g.y, wx, wy, 32),
    bounds: (p) => ({ x: p.x - 30, y: p.y - 30, w: 60, h: 60 }),
  }),
  kind({
    list: 'airBubblers',
    pos: ['x', 'y'],
    save: (ab) => {
      // La fase delle bolle si salva solo se non è zero (i livelli di prima restano uguali).
      const t = cycle120(ab.timer);
      return t !== 0 ? { x: round(ab.x), y: round(ab.y), timer: t } : { x: round(ab.x), y: round(ab.y) };
    },
    load: (o, j) => o.airBubblers.push({ x: j.x, y: j.y, timer: cycle120(j.timer) }),
    mirror: standing,
    erase: (ab, wx, wy) => near(ab.x, ab.y, wx, wy, ERASE_R),
    bounds: (p) => ({ x: p.x - 12, y: p.y - 12, w: 24, h: 24 }),
  }),
  kind({
    list: 'conveyors',
    pos: ['x', 'y'],
    save: (cv) => ({ x: round(cv.x), y: round(cv.y), width: cv.width, speed: cv.speed }),
    load: (o, j) => o.addConveyor(j.x, j.y, Math.max(32, j.width || 128), Number.isFinite(j.speed) ? j.speed : 2),
    mirror: (cv, axis, size) => (axis === 'h' ? { ...cv, x: size - cv.x, speed: opposite(cv.speed) } : null),
    erase: (cv, wx, wy) => Math.abs(cv.x - wx) < cv.width / 2 + 4 && wy >= cv.y - 12 && wy <= cv.y + 20,
  }),
  kind({
    list: 'flameJets',
    pos: ['x', 'y'],
    save: (fj) => ({
      x: round(fj.x),
      y: round(fj.y),
      period: fj.period,
      activeFrames: fj.activeFrames,
      height: fj.height,
      timer: fj.timer,
      ...(fj.laser ? { laser: true } : {}),
    }),
    load: (o, j) => {
      const period = Math.max(60, Math.floor(j.period || 150));
      const active = Math.max(12, Math.min(period - 50, Math.floor(j.activeFrames || 54)));
      o.addFlameJet(j.x, j.y, period, active, Math.max(32, j.height || 80), Math.max(0, Math.floor(j.timer || 0)) % period);
      if (j.laser) o.flameJets[o.flameJets.length - 1].laser = true;
    },
    mirror: standing,
    erase: (fj, wx, wy) => Math.abs(fj.x - wx) < 14 && wy >= fj.y - fj.height && wy <= fj.y + 8,
  }),
  kind({
    list: 'iceSheets',
    pos: ['x', 'y'],
    save: (ice) => ({ x: round(ice.x), y: round(ice.y), width: ice.width }),
    load: (o, j) => o.addIceSheet(j.x, j.y, num(j.width, 160, 32, 1024)),
    mirror: standing,
    erase: (ice, wx, wy) => Math.abs(ice.x - wx) < ice.width / 2 && Math.abs(ice.y - wy) < 10,
  }),
  kind({
    list: 'vines',
    pos: ['pivotX', 'pivotY'],
    save: (v) => ({ pivotX: round(v.pivotX), pivotY: round(v.pivotY), length: v.length, maxAngle: v.maxAngle, speed: v.speed, phase: v.phase }),
    load: (o, j) =>
      o.addVine(
        j.pivotX,
        j.pivotY,
        num(j.length, 96, 48, 176),
        num(j.maxAngle, 0.85, 0.17, 1.31),
        num(j.speed, 0.035, 0.015, 0.07),
        num(j.phase, 0, -1e6, 1e6)
      ),
    mirror: hanging,
    erase: (v, wx, wy) => near(v.pivotX, v.pivotY, wx, wy, 18) || near(v.x, v.y, wx, wy, 18),
  }),
  kind({
    list: 'quicksands',
    pos: ['x', 'y'],
    save: (qs) => ({ x: round(qs.x), y: round(qs.y), width: qs.width }),
    load: (o, j) => o.addQuicksand(j.x, j.y, num(j.width, 128, 48, 320)),
    mirror: standing,
    erase: (qs, wx, wy) => Math.abs(qs.x - wx) < qs.width / 2 && wy >= qs.y - 8 && wy <= qs.y + 48,
  }),
  kind({
    list: 'neonPlatforms',
    pos: ['x', 'y'],
    save: (np) => ({ x: round(np.x), y: round(np.y), width: np.width, period: np.period, onFrames: np.onFrames, timer: np.timer }),
    load: (o, j) => {
      const period = Math.floor(num(j.period, 150, 60, 300));
      const on = Math.floor(num(j.onFrames, 100, 40, period - 20));
      o.addNeonPlatform(j.x, j.y, num(j.width, 64, 32, 128), period, on, Math.floor(num(j.timer, 0, 0, period - 1)));
    },
    mirror: floating,
    erase: (np, wx, wy) => Math.abs(np.x - wx) < np.width / 2 + 4 && Math.abs(np.y + 4 - wy) < 12,
  }),
  kind({
    list: 'gravityZones',
    pos: ['x'],
    save: (gz) => ({ x: round(gz.x), width: gz.width, scale: gz.scale }),
    load: (o, j) => o.addGravityZone(j.x, num(j.width, 128, 48, 512), num(j.scale, 0.45, 0.3, 0.9)),
    mirror: (gz, axis, size) => (axis === 'h' ? { ...gz, x: size - gz.x } : { ...gz }),
    erase: (gz, wx) => Math.abs(gz.x - wx) <= 12,
  }),
  kind({
    list: 'enemies',
    pos: ['startX', 'startY'],
    save: (e) => ({
      startX: round(e.startX),
      startY: round(e.startY),
      vx: e.vx,
      ...(e.vy !== undefined ? { vy: e.vy } : {}),
      patrolRange: e.patrolRange,
      kind: e.kind,
      ...(e.phase !== 0 && Number.isFinite(e.phase) ? { phase: e.phase } : {}),
      ...(typeof e.cloakAlpha === 'number' && Number.isFinite(e.cloakAlpha) ? { cloakAlpha: Math.max(0, Math.min(1, e.cloakAlpha)) } : {}),
    }),
    load: (o, j) =>
      o.enemies.push({
        x: j.startX,
        y: j.startY,
        startX: j.startX,
        startY: j.startY,
        vx: j.vx,
        ...(j.vy !== undefined ? { vy: j.vy } : {}),
        patrolRange: j.patrolRange,
        kind: j.kind,
        alive: true,
        phase: typeof j.phase === 'number' && Number.isFinite(j.phase) ? j.phase : 0,
        ...(typeof j.cloakAlpha === 'number' && Number.isFinite(j.cloakAlpha) ? { cloakAlpha: Math.max(0, Math.min(1, j.cloakAlpha)) } : {}),
      }),
    mirror: (e, axis, size) => {
      if (axis === 'h') return { ...e, startX: size - e.startX, vx: opposite(e.vx) };
      return FLYING_ENEMIES.has(e.kind) ? { ...e, startY: size - e.startY } : null;
    },
    erase: (e, wx, wy) => near(e.x, e.y, wx, wy, ERASE_R + 4),
  }),
  kind({
    list: 'pluginBadniks',
    pos: ['x', 'y'],
    save: (b) => ({ kind: b.kind, x: round(b.startX), y: round(b.startY), config: { ...b.config } }),
    load: (o, j) => o.addPluginBadnik(j.kind, j.x, j.y, j.config ?? {}),
    mirror: (b, axis, size) => mirrorPlugin(b, axis, size, getBadnikPlugin(b.kind)),
    erase: (b, wx, wy) => near(b.startX, b.startY, wx, wy, ERASE_R + 4),
  }),
  kind({
    list: 'pluginGimmicks',
    pos: ['x', 'y'],
    save: (g) => ({ kind: g.kind, x: round(g.startX), y: round(g.startY), config: { ...g.config } }),
    load: (o, j) => o.addPluginGimmick(j.kind, j.x, j.y, j.config ?? {}),
    mirror: (g, axis, size) => mirrorPlugin(g, axis, size, getGimmickPlugin(g.kind)),
    erase: (g, wx, wy) => near(g.startX, g.startY, wx, wy, ERASE_R + 4),
  }),
  kind({
    list: 'scenery',
    pos: ['x', 'y'],
    save: (sc) => ({ ...sc }),
    load: (o, j) => o.scenery.push({ ...j }),
    mirror: standing,
    erase: (sc, wx, wy) => near(sc.x, sc.y - 24, wx, wy, ERASE_R + 8),
    bounds: (p) => ({ x: p.x - 20, y: p.y - 44, w: 40, h: 44 }),
  }),
  kind({
    // Confini della camera per zona (Milestone 8, punto 12): si prendono e si cancellano dalla maniglia in alto a sinistra.
    list: 'cameraZones',
    pos: ['x', 'y'],
    optional: true,
    save: (z) => ({ x: round(z.x), y: round(z.y), w: round(z.w), h: round(z.h) }),
    load: (o, j) => o.addCameraZone(j.x, j.y, num(j.w, CAMERA_ZONE_MIN_W * 2, CAMERA_ZONE_MIN_W, 4096), num(j.h, CAMERA_ZONE_MIN_H, CAMERA_ZONE_MIN_H, 4096)),
    mirror: boxed,
    erase: (z, wx, wy) => near(z.x + CAMERA_ZONE_HANDLE / 2, z.y + CAMERA_ZONE_HANDLE / 2, wx, wy, ERASE_R),
    bounds: (z) => ({ x: z.x, y: z.y, w: CAMERA_ZONE_HANDLE, h: CAMERA_ZONE_HANDLE }),
  }),
  kind({
    // Pareti di fondo (Milestone 7): come i confini della camera si prendono e si cancellano dalla maniglia in alto a
    // sinistra. La maniglia sta spesso dentro una mensola: la gomma toglie prima il terreno, e la parete solo con un
    // clic successivo sulla maniglia, dove il terreno non c'è più.
    list: 'backWalls',
    pos: ['x', 'y'],
    optional: true,
    save: (w) => ({ x: round(w.x), y: round(w.y), w: round(w.w), h: round(w.h) }),
    load: (o, j) => o.addBackWall(j.x, j.y, num(j.w, 64, 16, 4096), num(j.h, 64, 16, 4096)),
    mirror: boxed,
    erase: (w, wx, wy) => wx >= w.x && wx < w.x + BACK_WALL_HANDLE && wy >= w.y && wy < w.y + BACK_WALL_HANDLE,
    behindTerrain: true,
    bounds: (w) => ({ x: w.x, y: w.y, w: BACK_WALL_HANDLE, h: BACK_WALL_HANDLE }),
  }),
] as const;

type Item = Record<string, unknown>;
/** Le voci del registro viste senza il tipo del singolo elenco, per i giri su tutti gli elenchi. */
interface AnySpec {
  list: ObjectListKey;
  pos: readonly [string] | readonly [string, string];
  save: (o: Item) => Item | null;
  load: (objects: LevelObjects, j: Item) => void;
  mirror: (o: Item, axis: MirrorAxis, size: number) => Item | null;
  erase: (o: Item, wx: number, wy: number) => boolean;
  bounds?: (o: Item) => ObjectBounds;
  optional?: boolean;
  behindTerrain?: boolean;
}
const specs = OBJECT_KINDS as unknown as readonly AnySpec[];
const gameList = (objects: LevelObjects, key: ObjectListKey) => objects[key] as unknown as Item[];

/** La voce del registro per un elenco. */
export function objectKind(list: string): AnySpec | undefined {
  return specs.find((s) => s.list === list);
}

/** Elenchi e campi di posizione (per la validazione e la copia di zone). */
export const OBJECT_POSITION_FIELDS = Object.fromEntries(specs.map((s) => [s.list, s.pos])) as unknown as Readonly<
  Record<ObjectListKey, readonly string[]>
>;

/** Elenchi facoltativi: se mancano nel file restano mancanti (la validazione non li aggiunge vuoti). */
export const OPTIONAL_OBJECT_LISTS: ReadonlySet<string> = new Set(specs.filter((s) => s.optional).map((s) => s.list));

/** Tutti gli elenchi di oggetti del livello, come stanno nel file (nell'ordine del registro). */
export function saveObjectLists(objects: LevelObjects): Pick<SonicLevelJSON, ObjectListKey> {
  const out: Record<string, unknown[]> = {};
  for (const s of specs) {
    const list: Item[] = [];
    for (const o of gameList(objects, s.list)) {
      const j = s.save(o);
      if (j) list.push(j);
    }
    if (s.optional && list.length === 0) continue;
    out[s.list] = list;
  }
  return out as unknown as Pick<SonicLevelJSON, ObjectListKey>;
}

/** Carica nel gioco tutti gli elenchi presenti nel file (quelli che mancano restano vuoti). */
export function loadObjectLists(objects: LevelObjects, json: SonicLevelJSON): void {
  const src = json as unknown as Record<string, Item[] | undefined>;
  for (const s of specs) {
    for (const j of src[s.list] ?? []) s.load(objects, j);
  }
}

/**
 * Toglie gli oggetti che la gomma prende in (wx, wy); restituisce quanti. Con `terrainErased` (lo stesso clic ha tolto
 * del terreno) restano gli oggetti che stanno dietro il terreno, come le pareti di fondo.
 */
export function eraseObjectsAt(objects: LevelObjects, wx: number, wy: number, terrainErased = false): number {
  let removed = 0;
  for (const s of specs) {
    if (terrainErased && s.behindTerrain) continue;
    const list = gameList(objects, s.list);
    const kept = list.filter((o) => !s.erase(o, wx, wy));
    removed += list.length - kept.length;
    (objects as unknown as Record<string, Item[]>)[s.list] = kept;
  }
  return removed;
}

/** Toglie dal file gli oggetti con la posizione oltre `limitX` / `limitY`; restituisce quanti. */
export function dropObjectListsOutside(snap: SonicLevelJSON, limitX: number, limitY: number): number {
  let removed = 0;
  const lists = snap as unknown as Record<string, Item[] | undefined>;
  for (const s of specs) {
    const arr = lists[s.list];
    if (!arr) continue;
    const [fx, fy] = s.pos;
    const kept = arr.filter((o) => (o[fx] as number) < limitX && (fy === undefined || (o[fy] as number) < limitY));
    removed += arr.length - kept.length;
    lists[s.list] = kept;
  }
  return removed;
}

/** Cornice per trascinare l'oggetto `index` di un elenco senza Inspector; null se l'elenco non ne ha. */
export function simpleObjectBounds(objects: LevelObjects, list: string, index: number): ObjectBounds | null {
  const s = objectKind(list);
  const o = s?.bounds ? gameList(objects, s.list)[index] : undefined;
  return s?.bounds && o ? s.bounds(o) : null;
}

/** Elenchi che hanno una cornice semplice (`bounds`), nell'ordine del registro. */
export const SIMPLE_BOUNDS_LISTS: readonly ObjectListKey[] = specs.filter((s) => s.bounds).map((s) => s.list);

/** Gli elenchi di un blocco visti allo specchio; chi così girato non funziona resta fuori. */
export function mirrorObjectLists(lists: Readonly<Record<string, readonly Item[]>>, axis: MirrorAxis, size: number): Record<string, Item[]> {
  const out: Record<string, Item[]> = {};
  for (const [list, items] of Object.entries(lists)) {
    const s = objectKind(list);
    const kept = s ? items.map((o) => s.mirror(structuredClone(o), axis, size)).filter((o): o is Item => o !== null) : [];
    if (kept.length > 0) out[list] = kept;
  }
  return out;
}
