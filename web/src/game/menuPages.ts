/**
 * Le pagine del menu, senza grafica: che voci ci sono, dove stanno, come ci si muove e che cosa tocca un dito.
 * Le disegna `gfx/menuPagesArt.ts`; che cosa succede scegliendo una voce sta in `main.ts`.
 *
 * Regole valide per ogni pagina: un tocco solo sceglie e usa la voce, con i tasti le frecce scelgono e Invio usa,
 * INDIETRO è sempre in alto a sinistra. Non ci sono modi nascosti dietro un tasto.
 */
import { SCREEN_WIDTH } from '../engine/constants';
import type { StageRecord } from './runRecords';
import { BuiltInStageId, STAGES, StageInfo, stageInfo } from './stages';

export type HeroChoice = 'sonic_tails' | 'sonic' | 'tails' | 'knuckles';
export const HERO_ORDER: readonly HeroChoice[] = ['sonic_tails', 'sonic', 'tails', 'knuckles'];
export const HERO_LABELS: Record<HeroChoice, string> = {
  sonic_tails: 'SONIC & TAILS',
  sonic: 'SONIC',
  tails: 'TAILS',
  knuckles: 'KNUCKLES',
};
const HERO_NOTES: Record<HeroChoice, string> = {
  sonic_tails: 'Tails ti segue, ti porta in volo e lo può guidare un amico.',
  sonic: 'Il più veloce: drop dash, peel-out e scudo istantaneo.',
  tails: 'Vola per otto secondi e colpisce con le code.',
  knuckles: 'Plana, si arrampica e sfonda i muri.',
};

export interface CampaignSavePreview {
  stageId: BuiltInStageId;
  score: number;
  lives: number;
}

export type MenuPage = 'home' | 'adventure' | 'levels' | 'tests' | 'challenges' | 'editor' | 'options' | 'audio' | 'screen' | 'moves';

export const MENU_TITLES: Record<MenuPage, string> = {
  home: 'MENU',
  adventure: 'AVVENTURA',
  levels: 'SCEGLI LIVELLO',
  tests: 'LIVELLI DI PROVA',
  challenges: 'SFIDE',
  editor: 'EDITOR',
  options: 'OPZIONI',
  audio: 'AUDIO',
  screen: 'SCHERMO',
  moves: 'MOSSE E AIUTI',
};

/** Dove porta INDIETRO; dal menu principale si torna al titolo. */
export const MENU_PARENT: Record<MenuPage, MenuPage | null> = {
  home: null,
  adventure: 'home',
  levels: 'home',
  tests: 'levels',
  challenges: 'home',
  editor: 'home',
  options: 'home',
  audio: 'options',
  screen: 'options',
  moves: 'options',
};

/** Livelli di prova offerti dal menu: gli stessi del menu TEMPLATE dell'editor (`demoLevels.ts`, scaricato solo quando serve). */
export const TEST_LEVELS = [
  { id: 'demo:coast-blocks', label: 'EMERALD COAST A BLOCCHI', note: "Il terreno dell'Act intero, senza nemici: da provare.", picture: 'heroes' },
  { id: 'demo:kite-bay', label: 'BAIA DEGLI AQUILONI', note: 'Premi salto in volo al rombo di anelli per salire sui tetti.', picture: 'heroes' },
  { id: 'demo:hollow-cape', label: 'IL CAPO SCAVATO', note: 'La terza versione del primo luogo, per confronto.', picture: 'heroes' },
  { id: 'demo:coast-pilot', label: 'PILOTA EMERALD COAST', note: 'Un pezzo della prima prova, prima dei luoghi.', picture: 'heroes' },
  { id: 'demo:plugin-workshop', label: 'OFFICINA DEI PLUGIN', note: 'Nemici e meccanismi nuovi, uno alla volta.', picture: 'editor' },
] as const;

/** Le impostazioni che il menu mostra. */
export interface MenuSettings {
  heroChoice: HeroChoice;
  musicVolume: number;
  sfxVolume: number;
  dropDash: boolean;
  peelOut: boolean;
  coyote: boolean;
  jumpBuffer: boolean;
  timeAttackGhost: boolean;
  crtScanlines: boolean;
  aspect43: boolean;
  debugMode: boolean;
  emeralds: number;
}

export interface MenuData {
  settings: MenuSettings;
  /** Il valore che vale adesso: la scelta del giocatore o quella del sistema. */
  reduceFlashes: boolean;
  save: CampaignSavePreview | null;
  records: Partial<Record<BuiltInStageId, StageRecord>>;
  bestBossRushFrames: number | null;
  hasCustomLevel: boolean;
  /** Scelte di prova di SCEGLI LIVELLO: valgono solo per le partite aperte da lì e non si salvano. */
  startAtBoss: boolean;
  superTest: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Il disegno del riquadro a destra. */
export type MenuPicture = 'heroes' | 'zones' | 'boss' | 'special' | 'bonus' | 'editor' | 'sound' | 'screen' | 'stage';

export type MenuItemId =
  | BuiltInStageId
  | (typeof TEST_LEVELS)[number]['id']
  | 'adventure' | 'levels' | 'challenges' | 'editor' | 'options'
  | 'continue' | 'new' | 'hero' | 'tests' | 'start' | 'super'
  | 'bossRush' | 'special' | 'bonus' | 'ghost'
  | 'create' | 'play'
  | 'audio' | 'screen' | 'moves' | 'controls'
  | 'music' | 'sfx' | 'soundCheck'
  | 'aspect' | 'crt' | 'reduceFlash' | 'debug'
  | 'dropDash' | 'peelOut' | 'coyote' | 'jumpBuffer'
  | 'back';

export interface MenuItem {
  id: MenuItemId;
  /** go: apre o avvia; choice: gira fra i valori; bar: volume; act: tasto di un Act; back: INDIETRO. */
  kind: 'go' | 'choice' | 'bar' | 'act' | 'back';
  label: string;
  /** Seconda riga, più piccola. */
  sub?: string;
  value?: string;
  bar?: number;
  /** Spiegazione nel riquadro a destra (o in fondo, in SCEGLI LIVELLO). */
  note: string;
  picture?: MenuPicture;
  stage?: StageInfo;
  /** C'è ma adesso non si può usare: la nota dice perché. */
  disabled?: boolean;
  rect: Rect;
}

export interface MenuState {
  page: MenuPage;
  /** L'ultima voce scelta di ogni pagina: tornando la si ritrova. */
  chosen: Partial<Record<MenuPage, MenuItemId>>;
  /** Voce che aspetta una seconda conferma (NUOVA PARTITA con una partita salvata). */
  confirming: MenuItemId | null;
  /** Avviso al posto della nota, finché non si sceglie altro. */
  notice: string | null;
  /** Solo una conferma chiede di aprire un livello appena finito lo scaricamento. */
  pendingTest?: MenuItemId;
  /** Fotogramma in cui si è aperta la pagina, e in cui si è chiesta la conferma. */
  openedAt: number;
  askedAt: number;
}

/** Per tanti fotogrammi una pagina appena aperta non sente i tocchi: un doppio tocco non sceglie anche nella pagina dopo. */
export const TAP_SETTLE = 18;
/** La seconda conferma vale solo dopo mezzo secondo: prima è un doppio tocco, e l'avviso non si è ancora letto. */
export const CONFIRM_WAIT = 30;

export const createMenuState = (): MenuState => ({ page: 'home', chosen: {}, confirming: null, notice: null, openedAt: -TAP_SETTLE, askedAt: 0 });

export const MENU_LAYOUT = {
  list: { x: 12, y: 40, w: 252, h: 166, gap: 3, maxRow: 38 },
  panel: { x: 272, y: 40, w: 140, h: 166 },
  back: { x: 0, y: 0, w: 92, h: 32 },
  tile: { x: 8, y: 37, w: 99, h: 62, gapX: 4, gapY: 3, thumb: 34 },
  footerY: 210,
} as const;

const YES_NO = (on: boolean): string => (on ? 'SI' : 'NO');
/** Tempo in minuti e secondi, come nel punteggio. */
export function clock(frames: number): string {
  const s = Math.floor(frames / 60);
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}

type Row = Omit<MenuItem, 'rect'>;

function layoutRows(rows: readonly Row[]): MenuItem[] {
  const L = MENU_LAYOUT.list;
  const h = Math.min(L.maxRow, Math.floor((L.h - L.gap * (rows.length - 1)) / rows.length));
  return rows.map((r, i) => ({ ...r, rect: { x: L.x, y: L.y + i * (h + L.gap), w: L.w, h } }));
}

const back = (page: MenuPage): MenuItem => ({
  id: 'back',
  kind: 'back',
  label: MENU_PARENT[page] ? 'INDIETRO' : 'TITOLO',
  note: page === 'home' ? 'Torna alla schermata del titolo.' : MENU_PARENT[page] === 'home' ? 'Torna al menu principale.' : `Torna a ${MENU_TITLES[MENU_PARENT[page]!]}.`,
  rect: { ...MENU_LAYOUT.back },
});

const heroRow = (hero: HeroChoice): Row => ({
  id: 'hero', kind: 'choice', label: 'EROE', value: HERO_LABELS[hero], note: HERO_NOTES[hero], picture: 'heroes',
});

/** La partita salvata che si può continuare: all'inizio del primo Act non c'è niente da riprendere. */
export function resumableSave(data: MenuData): CampaignSavePreview | null {
  return data.save && data.save.stageId !== 'act1' ? data.save : null;
}

const stageName = (id: BuiltInStageId): string => `${stageInfo(id).zone} ACT ${stageInfo(id).act}`;

function levelsPage(data: MenuData): MenuItem[] {
  const T = MENU_LAYOUT.tile;
  const half = Math.floor((T.w - 3) / 2);
  const acts = STAGES.map((st): MenuItem => {
    const col = (st.zoneNumber - 1) % 4;
    const row = Math.floor((st.zoneNumber - 1) / 4);
    const rec = data.records[st.id];
    return {
      id: st.id,
      kind: 'act',
      label: `ACT ${st.act}`,
      sub: rec ? clock(rec.bestTimeFrames) : '-:--',
      note: rec
        ? `${rec.legacy ? 'Mappa vecchia' : 'Record'}: ${rec.bestScore} in ${clock(rec.bestTimeFrames)}. Boss: ${st.boss}`
        : `Mai finito. Boss: ${st.boss}`,
      picture: 'stage',
      stage: st,
      rect: {
        x: T.x + col * (T.w + T.gapX) + (st.act - 1) * (half + 3),
        y: T.y + row * (T.h + T.gapY) + T.thumb + 1,
        w: half,
        h: T.h - T.thumb - 1,
      },
    };
  });
  const y = T.y + 2 * (T.h + T.gapY) + 1;
  const full = 4 * T.w + 3 * T.gapX;
  const chip = Math.floor((full - 8) / 3);
  const chipRect = (i: number): Rect => ({ x: T.x + i * (chip + 4), y: y + 21, w: chip, h: 18 });
  return [
    ...acts,
    { id: 'tests', kind: 'go', label: 'LIVELLI DI PROVA', note: 'I luoghi nuovi, prima che entrino nella campagna.', rect: { x: T.x, y, w: full, h: 18 } },
    { ...heroRow(data.settings.heroChoice), label: '', rect: chipRect(0) },
    {
      id: 'start', kind: 'choice', label: '', value: data.startAtBoss ? 'DAL BOSS' : "DALL'INIZIO",
      note: data.startAtBoss ? "Si comincia davanti al boss dell'Act." : "Si gioca l'Act intero.", rect: chipRect(1),
    },
    {
      id: 'super', kind: 'choice', label: '', value: `SUPER: ${YES_NO(data.superTest)}`,
      note: data.superTest ? '7 smeraldi e 50 anelli: salta due volte e ti trasformi.' : 'Con SI provi Super Sonic senza raccogliere gli smeraldi.',
      rect: chipRect(2),
    },
  ];
}

function pageRows(page: Exclude<MenuPage, 'levels'>, data: MenuData): Row[] {
  const s = data.settings;
  const save = resumableSave(data);
  const toggle = (id: MenuItemId, label: string, on: boolean, note: string, picture: MenuPicture): Row => ({
    id, kind: 'choice', label, value: YES_NO(on), note, picture,
  });
  switch (page) {
    case 'home':
      return [
        {
          id: 'adventure', kind: 'go', label: 'AVVENTURA', sub: save ? `SALVATA: ${stageName(save.stageId)}` : 'LE 8 ZONE, UNA DOPO L\'ALTRA',
          note: 'La campagna intera, con la partita che si salva a ogni Act.', picture: 'heroes',
        },
        { id: 'levels', kind: 'go', label: 'SCEGLI LIVELLO', sub: '16 ACT E I LIVELLI DI PROVA', note: 'Vai subito dove vuoi, anche davanti a un boss.', picture: 'zones' },
        { id: 'challenges', kind: 'go', label: 'SFIDE', sub: 'BOSS RUSH, SMERALDI, FANTASMA', note: 'Tutti i boss di fila, gli stage speciali e la corsa contro il tuo record.', picture: 'boss' },
        { id: 'editor', kind: 'go', label: 'EDITOR', sub: 'CREA E GIOCA I TUOI LIVELLI', note: 'Disegna un livello, provalo e mandalo con un link.', picture: 'editor' },
        { id: 'options', kind: 'go', label: 'OPZIONI', sub: 'SUONO, SCHERMO, COMANDI', note: 'Volume, formato dello schermo, tasti e aiuti nei salti.', picture: 'screen' },
      ];
    case 'adventure':
      return [
        ...(save
          ? [{
              id: 'continue', kind: 'go', label: 'CONTINUA', sub: stageName(save.stageId),
              note: `${save.score} punti, ${save.lives} vite.`, picture: 'stage', stage: stageInfo(save.stageId),
            } satisfies Row]
          : []),
        {
          id: 'new', kind: 'go', label: 'NUOVA PARTITA', sub: stageName('act1'),
          note: save ? 'Ricomincia da capo: la partita salvata si perde.' : 'Si comincia dalla costa.', picture: 'stage', stage: stageInfo('act1'),
        },
        heroRow(s.heroChoice),
      ];
    case 'tests':
      return [
        ...TEST_LEVELS.map((t): Row => ({ id: t.id, kind: 'go', label: t.label, note: t.note, picture: t.picture })),
        heroRow(s.heroChoice),
      ];
    case 'challenges':
      return [
        {
          id: 'bossRush', kind: 'go', label: 'BOSS RUSH', sub: data.bestBossRushFrames ? `RECORD ${clock(data.bestBossRushFrames)}` : '8 BOSS DI FILA, A TEMPO',
          note: 'Gli otto boss degli Act 2, uno dopo l\'altro, contro il cronometro.', picture: 'boss',
        },
        { id: 'special', kind: 'go', label: 'STAGE SPECIALE', sub: `SMERALDI ${s.emeralds} DI 7`, note: 'Raccogli gli anelli e vinci uno smeraldo. Con tre puoi diventare Super Sonic.', picture: 'special' },
        { id: 'bonus', kind: 'go', label: 'STAGE BONUS', sub: 'IL FLIPPER', note: 'Respingenti, anelli e uno scudo da vincere.', picture: 'bonus' },
        toggle('ghost', 'FANTASMA', s.timeAttackGhost, 'Negli Act corri contro il tuo giro migliore.', 'heroes'),
        heroRow(s.heroChoice),
      ];
    case 'editor':
      return [
        { id: 'create', kind: 'go', label: 'APRI L\'EDITOR', sub: 'DISEGNA O CAMBIA UN LIVELLO', note: 'Sul computer è più comodo, ma funziona anche con le dita.', picture: 'editor' },
        {
          id: 'play', kind: 'go', label: 'GIOCA IL MIO LIVELLO', sub: data.hasCustomLevel ? 'L\'ULTIMO SALVATO' : 'NESSUN LIVELLO SALVATO', disabled: !data.hasCustomLevel,
          note: data.hasCustomLevel ? 'Il livello salvato nell\'editor su questo dispositivo.' : 'Prima salvane uno nell\'editor.', picture: 'heroes',
        },
        heroRow(s.heroChoice),
      ];
    case 'options':
      return [
        { id: 'audio', kind: 'go', label: 'AUDIO', sub: 'VOLUME E ASCOLTO', note: 'Volume di musica ed effetti, e tutti i brani da ascoltare.', picture: 'sound' },
        { id: 'screen', kind: 'go', label: 'SCHERMO', sub: 'FORMATO, RIGHE, LAMPI', note: 'Formato dell\'immagine, righe da vecchio televisore, meno lampi.', picture: 'screen' },
        { id: 'controls', kind: 'go', label: 'COMANDI', sub: 'TASTI E TASTIERA IN DUE', note: 'Cambia i tasti, o dividi la tastiera per giocare in due.', picture: 'editor' },
        { id: 'moves', kind: 'go', label: 'MOSSE E AIUTI', sub: 'DROP DASH, PEEL-OUT, SALTI', note: 'Le mosse di Sonic e gli aiuti nei salti.', picture: 'heroes' },
      ];
    case 'audio':
      return [
        { id: 'music', kind: 'bar', label: 'MUSICA', bar: s.musicVolume, value: `${Math.round(s.musicVolume * 100)}%`, note: 'Tocca la barra a sinistra per abbassare, a destra per alzare.', picture: 'sound' },
        { id: 'sfx', kind: 'bar', label: 'EFFETTI', bar: s.sfxVolume, value: `${Math.round(s.sfxVolume * 100)}%`, note: 'Tocca la barra a sinistra per abbassare, a destra per alzare.', picture: 'sound' },
        { id: 'soundCheck', kind: 'go', label: 'ASCOLTA BRANI ED EFFETTI', note: 'Tutte le musiche e tutti i suoni, uno per uno.', picture: 'sound' },
      ];
    case 'screen':
      return [
        { id: 'aspect', kind: 'choice', label: 'FORMATO', value: s.aspect43 ? '4:3' : '16:9', note: s.aspect43 ? 'Come sui televisori di una volta.' : 'Riempie gli schermi larghi.', picture: 'screen' },
        toggle('crt', 'RIGHE DA TELEVISORE', s.crtScanlines, 'Righe sottili come su un vecchio televisore.', 'screen'),
        toggle('reduceFlash', 'MENO LAMPI E SCOSSONI', data.reduceFlashes, 'Toglie lampi bianchi e scosse dello schermo.', 'screen'),
        toggle('debug', 'DATI TECNICI IN GIOCO', s.debugMode, 'Velocità, angoli e sensori: serve a chi costruisce i livelli.', 'editor'),
      ];
    case 'moves':
      return [
        toggle('dropDash', 'DROP DASH', s.dropDash, 'Tieni premuto salto in aria: Sonic riparte rotolando.', 'heroes'),
        toggle('peelOut', 'PEEL-OUT', s.peelOut, 'Da fermo, tieni su e premi salto: parte di corsa.', 'heroes'),
        toggle('coyote', 'SALTO OLTRE IL BORDO', s.coyote, 'Salti anche un attimo dopo aver lasciato il bordo.', 'heroes'),
        toggle('jumpBuffer', 'SALTO IN ANTICIPO', s.jumpBuffer, 'Se premi salto un attimo prima di toccare terra, vale lo stesso.', 'heroes'),
      ];
  }
}

/** Le voci della pagina con il loro posto; INDIETRO è l'ultima (dal menu principale porta al titolo). */
export function menuItems(page: MenuPage, data: MenuData): MenuItem[] {
  const items = page === 'levels' ? levelsPage(data) : layoutRows(pageRows(page, data));
  return [...items, back(page)];
}

/** La voce scelta: quella ricordata per la pagina, o la prima. */
export function chosenIndex(state: MenuState, items: readonly MenuItem[]): number {
  return Math.max(0, items.findIndex((it) => it.id === state.chosen[state.page]));
}

export function chooseItem(state: MenuState, item: MenuItem): void {
  if (state.confirming !== item.id) state.confirming = null;
  state.pendingTest = undefined;
  state.notice = null;
  state.chosen[state.page] = item.id;
}

/** Anche con Invio sulla prima voce, senza aver mosso la selezione. */
export function requestTestLevel(state: MenuState, item: MenuItem): void {
  chooseItem(state, item);
  state.pendingTest = item.id;
}

export function openPage(state: MenuState, page: MenuPage, tick: number): void {
  state.openedAt = tick;
  state.confirming = null;
  state.pendingTest = undefined;
  state.notice = null;
  // INDIETRO non si ricorda: riaprendo la pagina si riparte da una voce vera
  if (state.chosen[page] === 'back') delete state.chosen[page];
  state.page = page;
}

export const tapAllowed = (state: MenuState, tick: number): boolean => tick - state.openedAt >= TAP_SETTLE;

/** Una scelta che cancella qualcosa: la prima volta chiede, e dice di sì solo a una seconda scelta fatta con calma. */
export function confirmed(state: MenuState, id: MenuItemId, tick: number): boolean {
  if (state.confirming === id) return tick - state.askedAt >= CONFIRM_WAIT;
  state.confirming = id;
  state.askedAt = tick;
  return false;
}

/** Sposta la scelta con le frecce. Gli Act stanno in una griglia di due file da otto; il resto è un elenco. */
export function moveChoice(state: MenuState, items: readonly MenuItem[], dir: 'up' | 'down' | 'left' | 'right'): void {
  const n = items.length;
  const i = chosenIndex(state, items);
  const acts = items.filter((it) => it.kind === 'act').length;
  let next = i;
  if (i < acts) {
    if (dir === 'left' || dir === 'right') next = (i + (dir === 'right' ? 1 : acts - 1)) % acts;
    else if (dir === 'down') next = i + 8 < acts ? i + 8 : acts;
    else next = i >= 8 ? i - 8 : n - 1;
  } else if (dir === 'up' || dir === 'down') {
    next = i === acts && acts > 0 && dir === 'up' ? acts - 8 : (i + (dir === 'down' ? 1 : n - 1)) % n;
  }
  chooseItem(state, items[next]);
}

/** Zona della riga che regola il valore: nelle voci a scelta e nel volume, metà sinistra indietro e metà destra avanti. */
export function valueRect(item: MenuItem): Rect {
  const { x, y, w, h } = item.rect;
  // SI e NO lasciano posto a nomi lunghi; per il nome dell'eroe e per il volume serve mezza riga
  const vw = item.label === '' ? w : item.kind === 'choice' && (item.value ?? '').length <= 4 ? 64 : Math.floor(w * 0.52);
  return { x: x + w - vw, y, w: vw, h };
}

const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Il tasto INDIETRO in alto a sinistra: lo stesso posto anche in COMANDI e nell'ascolto dei brani. */
export const backButtonHit = (x: number, y: number): boolean => inside(MENU_LAYOUT.back, x, y);

/** La voce sotto il dito e da che parte la si regola (0: fuori dalla barra del volume, si sceglie soltanto). */
export function menuHit(items: readonly MenuItem[], x: number, y: number): { item: MenuItem; dir: -1 | 0 | 1 } | null {
  const item = items.find((it) => inside(it.rect, x, y));
  if (!item) return null;
  if (item.kind !== 'choice' && item.kind !== 'bar') return { item, dir: 1 };
  const v = valueRect(item);
  if (!inside(v, x, y)) return { item, dir: item.kind === 'bar' ? 0 : 1 };
  return { item, dir: x < v.x + v.w / 2 ? -1 : 1 };
}

/** Voci del menu di pausa, nell'ordine in cui appaiono. */
export const PAUSE_MENU_ITEMS = ['resume', 'restart', 'music', 'editor', 'levels', 'menu'] as const;
export type PauseMenuItem = (typeof PAUSE_MENU_ITEMS)[number];
export const PAUSE_LAYOUT = { x: SCREEN_WIDTH / 2 - 104, w: 208, y: 78, step: 19 } as const;

/** Voce della pausa sotto il dito, o -1. */
export function pauseItemAt(x: number, y: number): number {
  const L = PAUSE_LAYOUT;
  const i = Math.floor((y - L.y) / L.step);
  return x >= L.x && x < L.x + L.w && i >= 0 && i < PAUSE_MENU_ITEMS.length ? i : -1;
}
