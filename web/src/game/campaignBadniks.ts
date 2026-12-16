import { TILE_SIZE } from '../engine/constants';
import { TILE } from '../engine/tiles';
import type { LevelData } from './levelEmeraldCoast';
import type { EnemyObj } from './objectTypes';
import type { BuiltInStageId } from './stages';
import { SKIMMER_SIGHT, STROBE_SIGHT } from './zoneBadniks';

/**
 * Badnik delle Zone nella campagna: ogni Act incontra il nemico della sua Zona, da una a tre volte (Neon
 * Metropolis Act 1 e Orbital Fortress Act 1 nessuna: vedi sotto). Gli Act ridisegnati (`REDESIGNED_ACTS`) hanno
 * i posti pensati per il loro Badnik: da quattro a sei incontri, senza ritocchi.
 *
 * - La presentazione apre la Zona: è il primo incontro dell'Act 1, con i parametri più dolci, in un tratto
 *   dove si arriva a terra e piano (al più 9 px/frame). Gli altri incontri dell'Act 1 usano i parametri
 *   normali, quelli dell'Act 2 la variante più difficile.
 * - Due Act 1 non hanno un posto giusto per la presentazione con piccoli ritocchi, quindi il Badnik si presenta
 *   nell'Act 2 (lo Strobodrone al 14% del percorso, la Gravimina al 38%). Neon Metropolis: dove il percorso è
 *   libero, dalla piattaforma alta si cade davanti al drone a piena corsa. Orbital Fortress: i posti liberi sono
 *   sopra un anello gigante, dopo un acceleratore che lancerebbe l'eroe contro un Newtron, o dove si arriva a
 *   12 px/frame.
 *
 * Gli Act di oggi sono pieni di acceleratori, molle, monitor e loop, quindi i posti buoni sono pochi. Per
 * averne di più si fanno piccoli ritocchi (`clear`), al più due oggetti per incontro (tre per la
 * presentazione):
 * - monitor, segnapunti, getti di fiamma e spine si spostano di poco (al più 480 px), fuori dall'incontro, su
 *   un pavimento piano e sul percorso. Un segnapunti resta dalla stessa parte dell'incontro, un monitor alla
 *   sua quota (sullo stesso percorso), un pericolo ad almeno 128 px dagli altri pericoli;
 * - gli acceleratori che spingono avanti si spostano subito dopo il corpo del nemico, sullo stesso pavimento, e
 *   si tolgono solo se lì non c'è posto; quelli che spingono indietro si tolgono;
 * - nessun oggetto spostato scavalca un segnapunti: chi riparte da un segnapunti trova il tratto seguente con
 *   gli stessi oggetti di prima (i monitor rotti non tornano, e il boss si riprova da lì);
 * - respingenti e nemici classici si tolgono.
 * Quando un livello viene ridisegnato, i suoi incontri non hanno più bisogno di ritocchi: il disegno lascia i posti
 * liberi (oggi Emerald Coast Act 1, il livello pilota della Milestone 7).
 *
 * Regole per ogni incontro (le ricontrolla `web/tests/campaignBadniks.test.ts`, sul livello già ritoccato):
 * - nessuna trappola: attorno all'incontro niente che fermi l'eroe o lo rimandi indietro (monitor, muri,
 *   blocchi, spine, fiamme, sabbie, nastri, piattaforme, altalene, liane, respingenti, segnapunti, loop,
 *   gimmick), nessun anello gigante (al ritorno dallo Special Stage l'eroe riapparirebbe lì, alla stessa
 *   velocità) e nessun altro nemico; acceleratori, molle e tubi non subito prima, perché lancerebbero l'eroe
 *   dentro il nemico senza che lo veda. Le lastre di ghiaccio di Frost Glacier non contano: sono il
 *   pavimento della Zona;
 * - terreno adatto: piano dove nasce chi cammina, una pattuglia senza buchi né gradini; chi vola sta
 *   alla sua quota sopra il punto più alto che sorvola; chi si appende ha un soffitto o un'isola sopra;
 * - lontano dalla partenza (360 px), dall'arena del boss (480 px) e dagli altri incontri (600 px);
 * - con i ritocchi un giocatore automatico attraversa ogni Act fino al boss come nel livello originale, anche
 *   partendo con 11 o 23 frame di ritardo: nessun blocco o salto avanti nuovo, nessun tratto di 400 px più
 *   lento di 90 frame, e i segnapunti spostati si toccano ancora. Vulnerabile e con i nemici classici, nessun
 *   ritocco lo porta contro un nemico che non vede: nessun colpo nuovo preso a 9 px/frame o più (3 più che nel
 *   livello originale), in aria o appena atterrato. I getti di fiamma spostati si passano come prima in
 *   qualunque momento si arrivi.
 *
 * Molti prendono il posto di un nemico classico (`replaces`), così l'incontro resta dove il livello lo
 * prevedeva. Stalattibot e Ragnobot devono restare nell'inquadratura mentre l'eroe passa sotto (circa
 * 125 px sopra i piedi): si appendono al massimo 112 e 128 px sopra il pavimento. Dove il livello non ha un
 * soffitto o un'isola a quell'altezza, si aggiunge una mensola attraversabile di 4 tile (`ledge`), lontana
 * da anelli e oggetti e fuori dalle traiettorie di chi cade dall'alto.
 */

export type ZoneBadnikTier = 'intro' | 'normal' | 'hard';

/** Act ridisegnati con i posti pensati per il Badnik della Zona: da quattro a sei incontri, nessun ritocco. */
export const REDESIGNED_ACTS: readonly BuiltInStageId[] = ['act1'];

/** Parametri per livello di difficoltà (presentazione, normale, Act 2), per ogni Badnik delle Zone. */
export const ZONE_BADNIK_TIERS: Record<string, Record<ZoneBadnikTier, Record<string, number>>> = {
  skimmer: {
    intro: { dive: 64, speed: 80 },
    normal: { dive: 80, speed: 100 },
    hard: { dive: 96, speed: 120 },
  },
  'glyph-sentry': {
    intro: { range: 128, every: 150, mode: 0 },
    normal: { range: 160, every: 110, mode: 1 },
    hard: { range: 192, every: 90, mode: 2 },
  },
  'slag-roller': {
    intro: { speed: 80, cycle: 300 },
    normal: { speed: 100, cycle: 240 },
    hard: { speed: 120, cycle: 200 },
  },
  'icicle-drop': {
    intro: { width: 48, regrow: 240, shards: 0 },
    normal: { width: 64, regrow: 180, shards: 1 },
    hard: { width: 96, regrow: 150, shards: 1 },
  },
  'thread-spider': {
    intro: { speed: 80, pause: 60 },
    normal: { speed: 100, pause: 40 },
    hard: { speed: 120, pause: 30 },
  },
  'dune-lurker': {
    intro: { sniff: 160, leap: 48 },
    normal: { sniff: 200, leap: 64 },
    hard: { sniff: 240, leap: 80 },
  },
  'strobe-drone': {
    intro: { reload: 135, laser: 4 },
    normal: { reload: 90, laser: 5 },
    hard: { reload: 75, laser: 6 },
  },
  'grav-mine': {
    intro: { accel: 80, leash: 96, cycle: 180 },
    normal: { accel: 100, leash: 112, cycle: 150 },
    hard: { accel: 120, leash: 128, cycle: 120 },
  },
};

/** Oggetti che si possono spostare o togliere per liberare un incontro (i soli ritocchi ammessi ai livelli). */
export type ClearKind = 'monitor' | 'checkpoint' | 'flameJet' | 'spikes' | 'dashPad' | 'bumper' | 'enemy';

export interface CampaignBadnik {
  kind: string;
  x: number;
  y: number;
  tier: ZoneBadnikTier;
  /** Parametri legati al posto (pattuglia, filo); il resto viene dal livello di difficoltà. */
  config?: Record<string, number>;
  /** Nemico classico di cui prende il posto: tipo e x di partenza. */
  replaces?: readonly [EnemyObj['kind'], number];
  /** Mensola attraversabile da aggiungere sopra (colonne da tx0 a tx1, riga ty) a cui appendersi. */
  ledge?: readonly [number, number, number];
  /**
   * Ritocchi al livello per liberare l'incontro: [tipo, x attuale, nuova x, nuova y]. Monitor, segnapunti, getti di
   * fiamma, spine e acceleratori si spostano fuori dall'incontro, sullo stesso pavimento (senza nuova y) o, se lì non
   * c'è posto, su un pavimento piano del percorso lì vicino (con la nuova y; non gli acceleratori); respingenti,
   * nemici classici e gli acceleratori senza posto si tolgono (nuova x null).
   */
  clear?: readonly (readonly [ClearKind, number, number | null, number?])[];
}

export const CAMPAIGN_BADNIKS: Record<BuiltInStageId, readonly CampaignBadnik[]> = {
  // Emerald Coast Act 1 è ridisegnato (levelEmeraldCoastAct1.ts, «il vento di mare»): i posti sono pensati per il
  // Gabbiadrone. La presentazione sulla spiaggia aperta, poi la valle, la scogliera della svolta, il faraglione grande,
  // il promontorio e la spiaggia prima del faro: 104 px sopra il pavimento.
  act1: [
    { kind: 'skimmer', x: 2240, y: 552, tier: 'intro', config: { patrol: 64 } },
    { kind: 'skimmer', x: 4832, y: 552, tier: 'normal', config: { patrol: 64 } },
    { kind: 'skimmer', x: 7584, y: 440, tier: 'normal', config: { patrol: 64 } },
    { kind: 'skimmer', x: 9536, y: 536, tier: 'normal', config: { patrol: 64 } },
    { kind: 'skimmer', x: 12160, y: 440, tier: 'normal', config: { patrol: 64 } },
    { kind: 'skimmer', x: 13792, y: 552, tier: 'normal', config: { patrol: 64 } },
  ],
  act2: [
    { kind: 'skimmer', x: 5069, y: 312, tier: 'hard', config: { patrol: 64 }, clear: [['dashPad', 4992, null]] },
    { kind: 'skimmer', x: 7039, y: 312, tier: 'hard', config: { patrol: 64 }, clear: [['bumper', 7168, null]] },
  ],
  ruins: [
    { kind: 'glyph-sentry', x: 6399, y: 421, tier: 'intro', clear: [['dashPad', 6416, null]] },
    { kind: 'glyph-sentry', x: 7164, y: 421, tier: 'normal', clear: [['enemy', 7328, null]] },
  ],
  ruins2: [
    { kind: 'glyph-sentry', x: 6112, y: 261, tier: 'hard', replaces: ['sol', 6112] },
    { kind: 'glyph-sentry', x: 6808, y: 421, tier: 'hard' },
    { kind: 'glyph-sentry', x: 7414, y: 421, tier: 'hard', clear: [['bumper', 7328, null]] },
  ],
  foundry: [
    { kind: 'slag-roller', x: 7131, y: 423, tier: 'intro', config: { patrol: 128 }, clear: [['enemy', 7136, null]] },
  ],
  foundry2: [
    { kind: 'slag-roller', x: 7408, y: 695, tier: 'hard', config: { patrol: 128 },
      clear: [['flameJet', 7304, 7224], ['flameJet', 7432, 7096]] },
  ],
  glacier: [
    { kind: 'icicle-drop', x: 2732, y: 659, tier: 'intro', ledge: [168, 171, 39], clear: [['dashPad', 2464, null]] },
    { kind: 'icicle-drop', x: 4504, y: 899, tier: 'normal', replaces: ['newtron', 4440] },
    { kind: 'icicle-drop', x: 5560, y: 899, tier: 'normal',
      replaces: ['crabmeat', 5560], clear: [['enemy', 5576, null]] },
  ],
  glacier2: [
    { kind: 'icicle-drop', x: 771, y: 803, tier: 'hard' },
    { kind: 'icicle-drop', x: 4872, y: 771, tier: 'hard',
      replaces: ['motobug', 4808], ledge: [302, 305, 46], clear: [['enemy', 5016, null]] },
    { kind: 'icicle-drop', x: 6264, y: 419, tier: 'hard', ledge: [389, 392, 24] },
  ],
  jungle: [
    { kind: 'thread-spider', x: 1000, y: 761, tier: 'intro', config: { length: 72 },
      replaces: ['motobug', 968], ledge: [60, 63, 45] },
    { kind: 'thread-spider', x: 5345, y: 601, tier: 'normal', config: { length: 72 }, ledge: [332, 335, 35] },
    { kind: 'thread-spider', x: 6376, y: 761, tier: 'normal', config: { length: 72 },
      replaces: ['motobug', 6312], ledge: [396, 399, 45] },
  ],
  jungle2: [
    { kind: 'thread-spider', x: 808, y: 761, tier: 'hard', config: { length: 72 },
      replaces: ['crabmeat', 744], ledge: [48, 51, 45] },
    { kind: 'thread-spider', x: 2451, y: 569, tier: 'hard', config: { length: 80 },
      ledge: [151, 154, 33], clear: [['dashPad', 2368, null]] },
    { kind: 'thread-spider', x: 4888, y: 793, tier: 'hard', config: { length: 40 },
      replaces: ['crabmeat', 4920], clear: [['dashPad', 4704, 4969]] },
  ],
  desert: [
    // Senza l'acceleratore a 5856 si resta sulla strada bassa e, saltato il monitor a 6312, si atterra davanti al
    // Motobug a 6632: si toglie anche quello
    { kind: 'dune-lurker', x: 5893, y: 852, tier: 'intro', config: { patrol: 96 },
      clear: [['dashPad', 5856, null], ['enemy', 6632, null]] },
    { kind: 'dune-lurker', x: 7144, y: 692, tier: 'normal', config: { patrol: 96 }, clear: [['dashPad', 7168, null]] },
  ],
  desert2: [
    { kind: 'dune-lurker', x: 2175, y: 852, tier: 'hard', config: { patrol: 96 }, clear: [['dashPad', 2208, 2280]] },
    { kind: 'dune-lurker', x: 3816, y: 980, tier: 'hard', config: { patrol: 96 }, replaces: ['crabmeat', 3752] },
    { kind: 'dune-lurker', x: 5035, y: 852, tier: 'hard', config: { patrol: 96 }, clear: [['dashPad', 4992, null]] },
  ],
  neon: [],
  neon2: [
    { kind: 'strobe-drone', x: 1368, y: 840, tier: 'intro', config: { patrol: 24 },
      replaces: ['newtron', 1432], clear: [['bumper', 1536, null], ['enemy', 1176, null]] },
    { kind: 'strobe-drone', x: 5112, y: 968, tier: 'hard', config: { patrol: 24 }, replaces: ['motobug', 5112] },
    { kind: 'strobe-drone', x: 6612, y: 840, tier: 'hard', config: { patrol: 24 },
      clear: [['checkpoint', 6608, 6288, 992], ['enemy', 6424, null]] },
  ],
  fortress: [],
  fortress2: [
    { kind: 'grav-mine', x: 3812, y: 584, tier: 'intro', clear: [['dashPad', 3872, null]] },
    { kind: 'grav-mine', x: 4824, y: 936, tier: 'hard', replaces: ['newtron', 4856] },
    { kind: 'grav-mine', x: 8440, y: 808, tier: 'hard',
      replaces: ['crabmeat', 8440], clear: [['dashPad', 8224, 8617]] },
  ],
};

/** Parametri completi di un Badnik della campagna: livello di difficoltà più quelli del posto. */
export function campaignBadnikConfig(b: CampaignBadnik): Record<string, number> {
  return { ...ZONE_BADNIK_TIERS[b.kind]?.[b.tier], ...b.config };
}

/**
 * Fin dove arriva l'incontro attorno a x: la pattuglia, oppure quanto lontano il Badnik vede o colpisce
 * (la Sentinella fino al suo `range`, lo Strobodrone fino a STROBE_SIGHT oltre la pattuglia, il Gabbiadrone
 * fino a SKIMMER_SIGHT oltre la pattuglia: picchia su chi vede lì sotto).
 */
export function encounterReach(b: CampaignBadnik): number {
  const cfg = campaignBadnikConfig(b);
  switch (b.kind) {
    case 'skimmer':
      return cfg.patrol + SKIMMER_SIGHT;
    case 'strobe-drone':
      return cfg.patrol + STROBE_SIGHT;
    case 'glyph-sentry':
      return cfg.range;
    case 'slag-roller':
    case 'dune-lurker':
      return cfg.patrol / 2 + 24;
    case 'grav-mine':
      return cfg.leash + 16;
    case 'icicle-drop':
      return cfg.width / 2 + 24;
    default:
      return 48; // Ragnobot: scende sul posto
  }
}

interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  what: string;
  /** Se l'oggetto si può spostare o togliere: il suo tipo e la sua x. */
  clear?: readonly [ClearKind, number];
  /** Acceleratore che spinge verso destra, nel verso in cui si attraversa l'Act. */
  forward?: boolean;
}

/**
 * Fin dove arriva il corpo del Badnik, senza la vista. Un acceleratore o una molla che spingono avanti o in su,
 * oltre questo punto, portano via l'eroe che ha già superato il nemico: lo Strobodrone e il Gabbiadrone vedono
 * lontano, ma il loro corpo resta nella pattuglia. In picchiata il Gabbiadrone esce dalla pattuglia verso l'eroe,
 * ma al più a 2,4 px/frame: chi l'ha già superato correndo gli resta davanti, anche se una molla lo lancia in su.
 */
export function encounterBody(b: CampaignBadnik): number {
  return b.kind === 'strobe-drone' || b.kind === 'skimmer' ? campaignBadnikConfig(b).patrol + 16 : encounterReach(b);
}

/** Un oggetto che rende l'incontro una trappola. */
export interface EncounterTrap {
  what: string;
  clear?: readonly [ClearKind, number];
}

/**
 * Cosa trasforma un incontro in una trappola, oppure null. `floor` è il pavimento su cui si gioca.
 * - Attorno all'incontro (portata + 32 px per parte, dal pavimento a 72 px sopra) niente che fermi l'eroe
 *   o lo rimandi indietro: monitor, muri, blocchi, rocce, spine, fiamme, sabbie, nastri, cornicioni,
 *   piattaforme, altalene, liane, respingenti, segnapunti, anelli giganti, loop, zone di gravità, gimmick.
 * - Acceleratori, molle e tubi in nessun punto da 160 px prima dell'incontro fino alla sua fine: lancerebbero
 *   l'eroe dentro il nemico senza dargli il tempo di vederlo. Dopo il nemico conta solo il suo corpo per gli
 *   acceleratori che spingono avanti e per le molle (spingono tutte in su o avanti, `encounterBody`): portano
 *   via l'eroe che lo ha già superato.
 * - Nessun altro nemico classico entro la portata + 96 px (e 160 px in verticale).
 * Le lastre di ghiaccio di Frost Glacier non contano: sono il pavimento della Zona, non fermano e non
 * lanciano, e sotto uno Stalattibot si scivola via.
 */
export function encounterTrap(level: LevelData, b: CampaignBadnik, floor: number): string | null {
  return encounterTraps(level, b, floor)[0]?.what ?? null;
}

/** Tutti gli oggetti e i nemici che rendono l'incontro una trappola (stessa regola di encounterTrap). */
export function encounterTraps(level: LevelData, b: CampaignBadnik, floor: number): EncounterTrap[] {
  const o = level.objects;
  const stop: Box[] = [];
  const at = (list: readonly { x: number; y: number }[], what: string, w: number, h: number, kind?: ClearKind) => {
    for (const q of list) {
      stop.push({ x0: q.x - w / 2, x1: q.x + w / 2, y0: q.y - h, y1: q.y + h, what, clear: kind && [kind, q.x] });
    }
  };
  /** Oggetti larghi con la x al centro. */
  const wide = (list: readonly { x: number; y: number; width: number }[], what: string, h: number) => {
    for (const q of list) stop.push({ x0: q.x - q.width / 2, x1: q.x + q.width / 2, y0: q.y - h, y1: q.y + h, what });
  };
  at(o.monitors, 'monitor', 32, 32, 'monitor');
  at(o.checkpoints, 'segnapunti', 16, 48, 'checkpoint');
  at(o.flameJets, 'fiamma', 32, 96, 'flameJet');
  at(o.spikes, 'spine', 32, 16, 'spikes');
  at(o.bumpers, 'respingente', 32, 32, 'bumper');
  at(o.pushBlocks, 'blocco', 32, 32);
  // Un anello gigante porta allo Special Stage: al ritorno l'eroe riappare lì, alla stessa velocità, addosso al nemico
  at(o.giantRings, 'anello gigante', 64, 64);
  at(o.rocks, 'roccia', 32, 32);
  at(o.pluginGimmicks.map((g) => ({ x: g.startX, y: g.startY })), 'gimmick', 64, 64);
  wide(o.conveyors, 'nastro', 16);
  wide(o.collapsingLedges, 'cornicione', 16);
  wide(o.quicksands, 'sabbie', 32);
  wide(o.neonPlatforms, 'piattaforma neon', 16);
  for (const q of o.breakableWalls) stop.push({ x0: q.x - 8, x1: q.x + 40, y0: q.y - 16, y1: q.y + 80, what: 'muro' });
  for (const q of o.gravityZones) stop.push({ x0: q.x - q.width / 2, x1: q.x + q.width / 2, y0: -Infinity, y1: Infinity, what: 'gravità' });
  for (const q of o.vines) {
    stop.push({ x0: q.pivotX - q.length, x1: q.pivotX + q.length, y0: q.pivotY, y1: q.pivotY + q.length + 24, what: 'liana' });
  }
  for (const q of o.movingPlatforms) {
    stop.push({ x0: q.baseX - q.ampX - 32, x1: q.baseX + q.ampX + 32, y0: q.baseY - q.ampY - 16, y1: q.baseY + q.ampY + 16, what: 'piattaforma' });
  }
  for (const q of o.swingingPlatforms) {
    const r = q.chainLinks * TILE_SIZE + 24;
    stop.push({ x0: q.pivotX - r, x1: q.pivotX + r, y0: q.pivotY, y1: q.pivotY + r, what: 'altalena' });
  }
  for (const l of level.loops ?? []) {
    const cx = l.centerTx * TILE_SIZE;
    const r = l.radiusTiles * TILE_SIZE;
    stop.push({ x0: cx - r, x1: cx + r, y0: -Infinity, y1: Infinity, what: 'loop' });
  }
  const launch: Box[] = [
    ...o.dashPads.map(
      (q): Box => ({ x0: q.x - 16, x1: q.x + 16, y0: q.y - 16, y1: q.y + 16, what: 'acceleratore', clear: ['dashPad', q.x], forward: q.dir > 0 })
    ),
    // Le molle spingono in su, a destra o in diagonale: mai indietro
    ...o.springs.map((q): Box => ({ x0: q.x - 16, x1: q.x + 16, y0: q.y - 16, y1: q.y + 16, what: 'molla', forward: true })),
    ...o.speedTubes.map((q): Box => ({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, y0: q.y - q.h / 2, y1: q.y + q.h / 2, what: 'tubo' })),
  ];
  const reach = encounterReach(b);
  const hits = (q: Box, x0: number, x1: number) => q.x1 >= x0 && q.x0 <= x1 && q.y1 >= floor - 72 && q.y0 <= floor + 32;
  const out: EncounterTrap[] = [];
  for (const q of stop) if (hits(q, b.x - reach - 32, b.x + reach + 32)) out.push({ what: q.what, clear: q.clear });
  const body = encounterBody(b);
  for (const q of launch) {
    if (hits(q, b.x - reach - 160, b.x + (q.forward ? body : reach) + 16)) out.push({ what: q.what, clear: q.clear });
  }
  for (const q of o.enemies) {
    if (b.replaces && q.kind === b.replaces[0] && q.startX === b.replaces[1]) continue;
    if (Math.abs(q.startX - b.x) <= reach + 96 && Math.abs(q.startY - floor) <= 160) {
      out.push({ what: `${q.kind}@${q.startX}`, clear: ['enemy', q.startX] });
    }
  }
  return out;
}

/**
 * Sposta (alla nuova x) o toglie (null) un oggetto del livello per liberare un incontro. L'oggetto deve
 * esserci una sola volta alla sua x: se il livello cambia, l'errore lo dice subito invece di toccare
 * l'oggetto sbagliato.
 */
function clearObject(level: LevelData, kind: ClearKind, x: number, nx: number | null, ny?: number): void {
  const o = level.objects;
  const only = (n: number) => {
    if (n !== 1) throw new Error(`campaignBadniks: ${kind}@${x} trovato ${n} volte in ${level.name}`);
  };
  if (kind === 'enemy') {
    only(o.enemies.filter((e) => e.startX === x).length);
    o.enemies.splice(o.enemies.findIndex((e) => e.startX === x), 1);
    return;
  }
  const lists: Record<Exclude<ClearKind, 'enemy'>, { x: number; y: number }[]> = {
    monitor: o.monitors,
    checkpoint: o.checkpoints,
    flameJet: o.flameJets,
    spikes: o.spikes,
    dashPad: o.dashPads,
    bumper: o.bumpers,
  };
  const list = lists[kind];
  only(list.filter((q) => q.x === x).length);
  const i = list.findIndex((q) => q.x === x);
  if (nx === null) list.splice(i, 1);
  else {
    list[i].x = nx;
    if (ny !== undefined) list[i].y = ny;
  }
}

/**
 * Mette i Badnik della Zona in un Act appena costruito: aggiunge le mensole a cui si appendono, toglie
 * i nemici classici di cui prendono il posto e fa i piccoli ritocchi che liberano l'incontro (`clear`).
 */
export function placeCampaignBadniks(id: BuiltInStageId, level: LevelData): void {
  const o = level.objects;
  for (const b of CAMPAIGN_BADNIKS[id] ?? []) {
    if (b.ledge) {
      const [tx0, tx1, ty] = b.ledge;
      for (let tx = tx0; tx <= tx1; tx++) level.terrain.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
    }
    if (b.replaces) {
      const [kind, x] = b.replaces;
      const n = o.enemies.filter((e) => e.kind === kind && e.startX === x).length;
      if (n !== 1) throw new Error(`campaignBadniks: ${kind}@${x} trovato ${n} volte in ${level.name}`);
      o.enemies.splice(o.enemies.findIndex((e) => e.kind === kind && e.startX === x), 1);
    }
    for (const [kind, x, nx, ny] of b.clear ?? []) clearObject(level, kind, x, nx, ny);
    o.addPluginBadnik(b.kind, b.x, b.y, campaignBadnikConfig(b));
  }
}
