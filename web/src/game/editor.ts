import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../engine/constants';
import { TILE } from '../engine/tiles';
import { SpriteAtlas } from '../gfx/pixelAtlas';
import { LevelData, buildEmeraldCoastAct1 } from './levelEmeraldCoast';
import { buildEmeraldCoastAct2 } from './levelEmeraldCoastAct2';
import { buildHydroRuinsAct1 } from './levelHydroRuins';
import { buildHydroRuinsAct2 } from './levelHydroRuinsAct2';
import {
  SonicLevelJSON,
  cloneLevelData,
  createBlankCustomLevel,
  deserializeLevel,
  loadCustomLevelFromStorage,
  saveCustomLevelToStorage,
  serializeLevel,
} from './levelSerializer';
import { applyBoxFill, encodeLevelToShareCode, resizeLevelWidth } from './levelShare';
import { MonitorKind } from './objects';

export type EditorToolId =
  | 'grass'
  | 'dirt'
  | 'box_fill'
  | 'platform'
  | 'slope45_up'
  | 'slope45_down'
  | 'slope26_up'
  | 'slope26_down'
  | 'loop360'
  | 'erase'
  | 'bridge'
  | 'collapsing'
  | 'swing'
  | 'speed_tube'
  | 'spring_up'
  | 'spring_diag'
  | 'dash_pad'
  | 'bumper'
  | 'push_block'
  | 'air_bubbler'
  | 'motobug'
  | 'crabmeat'
  | 'buzzbomber'
  | 'chopper'
  | 'coconuts'
  | 'newtron'
  | 'sol'
  | 'masher'
  | 'ring'
  | 'ring_row'
  | 'giant_ring'
  | 'monitor'
  | 'breakable_wall'
  | 'rock'
  | 'spikes'
  | 'checkpoint'
  | 'signpost'
  | 'palm'
  | 'ruins_pillar'
  | 'waterfall'
  | 'spawn';

export type EditorTabId = 'terreno' | 'gimmick' | 'nemici' | 'oggetti';

const MONITOR_CYCLE: MonitorKind[] = ['ring', 'flame', 'bubble', 'lightning', 'shoes', 'invincibility'];

const MONITOR_CARD_FRAME: Record<MonitorKind, number> = {
  ring: 2,
  shoes: 3,
  bubble: 5,
  flame: 6,
  lightning: 7,
  invincibility: 8,
};

const TABS: Array<{
  id: EditorTabId;
  label: string;
  tools: Array<{ id: EditorToolId; label: string; title: string }>;
}> = [
  {
    id: 'terreno',
    label: 'TERRENO',
    tools: [
      { id: 'grass', label: 'Prato', title: 'Terreno erboso + riempimento terra sotto' },
      { id: 'dirt', label: 'Terra', title: 'Blocco terra piena' },
      { id: 'box_fill', label: '▭ Box', title: 'Trascina un rettangolo per riempire (tasto destro = svuota area)' },
      { id: 'platform', label: 'Isola', title: 'Piattaforma sospesa con base rocciosa' },
      { id: 'slope45_up', label: '↗45°', title: 'Salita 45°' },
      { id: 'slope45_down', label: '↘45°', title: 'Discesa 45°' },
      { id: 'slope26_up', label: '↗26°', title: 'Salita dolce 26° (2 tile)' },
      { id: 'slope26_down', label: '↘26°', title: 'Discesa dolce 26° (2 tile)' },
      { id: 'loop360', label: 'Loop 360°', title: 'Stampa un giro della morte 360° completo' },
      { id: 'erase', label: 'Gomma', title: 'Cancella tile, oggetti o loop (anche tasto destro)' },
    ],
  },
  {
    id: 'gimmick',
    label: 'GIMMICK',
    tools: [
      { id: 'dash_pad', label: 'Dash Pad', title: 'Acceleratore 16-bit (si aggancia al suolo)' },
      { id: 'spring_up', label: 'Molla ↑', title: 'Molla rossa verticale' },
      { id: 'spring_diag', label: 'Molla ↗', title: 'Molla rossa diagonale' },
      { id: 'bridge', label: 'Ponte', title: 'Ponte fisico di 12 tronchi' },
      { id: 'collapsing', label: 'Crollo', title: 'Piattaforma crollante' },
      { id: 'swing', label: 'Pendolo', title: 'Piattaforma a pendolo con catena' },
      { id: 'speed_tube', label: 'Tunnel-S', title: 'Zona S-Tube ad alta velocità' },
      { id: 'bumper', label: 'Bumper', title: 'Bumper Pinball radiale (rimbalza in ogni direzione)' },
      { id: 'push_block', label: 'Blocco', title: 'Blocco spingibile (puzzle & piattaforme)' },
      { id: 'air_bubbler', label: 'Bolle', title: 'Soffiatore bolle d\'aria subacquee' },
    ],
  },
  {
    id: 'nemici',
    label: 'NEMICI',
    tools: [
      { id: 'motobug', label: 'MotoBug', title: 'Badnik Moto Bug su ruota' },
      { id: 'crabmeat', label: 'Crabmeat', title: 'Granchio Crabmeat spara-sfere' },
      { id: 'buzzbomber', label: 'Buzz', title: 'Vespa volante Buzz Bomber' },
      { id: 'chopper', label: 'Chopper', title: 'Pesce Chopper saltante' },
      { id: 'coconuts', label: 'Coconuts', title: 'Scimmia Coconuts arrampicatrice lancia-noci' },
      { id: 'newtron', label: 'Newtron', title: 'Camaleonte Newtron mimetico spara-laser' },
      { id: 'sol', label: 'Sol', title: 'Badnik Sol con 4 sfere di fuoco orbitanti' },
      { id: 'masher', label: 'Masher', title: 'Piranha Masher saltante dall\'acqua' },
    ],
  },
  {
    id: 'oggetti',
    label: 'OGGETTI',
    tools: [
      { id: 'ring', label: 'Ring', title: 'Singolo anello' },
      { id: 'ring_row', label: '5 Ring', title: 'Fila di 5 anelli' },
      { id: 'giant_ring', label: 'Giant Ring', title: 'Anello Gigante Special Stage' },
      { id: 'monitor', label: 'TV', title: 'Monitor (clicca ancora per cambiare scudo/potere)' },
      { id: 'breakable_wall', label: 'Muro', title: 'Muro rompibile (Spindash / Knuckles)' },
      { id: 'rock', label: 'Roccia', title: 'Roccia solida' },
      { id: 'spikes', label: 'Spine', title: 'Spine verticali (sicure di lato, letali sopra)' },
      { id: 'checkpoint', label: 'Starpost', title: 'Checkpoint Starpost' },
      { id: 'signpost', label: 'Cartello', title: 'Cartello fine livello' },
      { id: 'palm', label: 'Palma', title: 'Palma 16-bit Emerald Coast' },
      { id: 'ruins_pillar', label: 'Colonna', title: 'Totem / Colonna Antica Hydro Ruins' },
      { id: 'waterfall', label: 'Cascata', title: 'Cascata animata di sfondo' },
      { id: 'spawn', label: 'Spawn', title: 'Punto di partenza eroe' },
    ],
  },
];

const GROUND_ANCHORED_TOOLS = new Set<EditorToolId>([
  'monitor',
  'spring_up',
  'spring_diag',
  'dash_pad',
  'push_block',
  'rock',
  'spikes',
  'breakable_wall',
  'checkpoint',
  'signpost',
  'motobug',
  'crabmeat',
  'newtron',
  'palm',
  'ruins_pillar',
  'air_bubbler',
  'spawn',
]);

const AIR_ONLY_TOOLS = new Set<EditorToolId>([
  'ring',
  'ring_row',
  'giant_ring',
  'bumper',
  'buzzbomber',
  'chopper',
  'coconuts',
  'sol',
  'masher',
  'collapsing',
  'swing',
  'bridge',
]);

export interface PlacementCheck {
  valid: boolean;
  tx: number;
  ty: number;
  snapped: boolean;
  reason?: string;
}

/**
 * Pure anti-burial & smart surface-snap validator!
 * Guarantees monitors/springs/spikes/rings/enemies can NEVER be buried inside solid dirt!
 */
export function validateEditorPlacement(
  level: LevelData,
  tool: EditorToolId,
  tx: number,
  ty: number
): PlacementCheck {
  const t = level.terrain;
  if (!t.inBounds(tx, ty)) {
    return { valid: false, tx, ty, snapped: false, reason: 'FUORI MAPPA' };
  }

  // Terrain brushes & eraser can always operate on any in-bounds tile
  if (
    tool === 'grass' ||
    tool === 'dirt' ||
    tool === 'box_fill' ||
    tool === 'platform' ||
    tool === 'slope45_up' ||
    tool === 'slope45_down' ||
    tool === 'slope26_up' ||
    tool === 'slope26_down' ||
    tool === 'loop360' ||
    tool === 'erase' ||
    tool === 'speed_tube' ||
    tool === 'waterfall'
  ) {
    return { valid: true, tx, ty, snapped: false };
  }

  const isSolid = (x: number, y: number) => t.inBounds(x, y) && t.solid[y * t.width + x] !== TILE.EMPTY;

  // NEVER allow burying objects inside solid ground!
  if (isSolid(tx, ty)) {
    return { valid: false, tx, ty, snapped: false, reason: 'TERRENO SOLIDO! PIAZZA IN SUPERFICIE' };
  }

  // Ground-anchored items: automatically snap down up to 4 empty tiles onto the floor surface!
  if (GROUND_ANCHORED_TOOLS.has(tool)) {
    // Tall items also need headroom above
    const needsTwoTilesHigh =
      tool === 'monitor' ||
      tool === 'push_block' ||
      tool === 'spikes' ||
      tool === 'breakable_wall' ||
      tool === 'checkpoint' ||
      tool === 'signpost' ||
      tool === 'spawn';

    let snapTy = ty;
    let foundFloor = isSolid(tx, snapTy + 1);
    if (!foundFloor) {
      for (let d = 1; d <= 4; d++) {
        if (isSolid(tx, ty + d + 1) && !isSolid(tx, ty + d)) {
          snapTy = ty + d;
          foundFloor = true;
          break;
        }
      }
    }

    if (!foundFloor) {
      return { valid: false, tx, ty, snapped: false, reason: 'SERVE UN PAVIMENTO SOTTO!' };
    }
    if (needsTwoTilesHigh && isSolid(tx, snapTy - 1)) {
      return { valid: false, tx, ty: snapTy, snapped: false, reason: 'SPAZIO INSUFFICIENTE IN ALTEZZA' };
    }
    return { valid: true, tx, ty: snapTy, snapped: snapTy !== ty };
  }

  if (AIR_ONLY_TOOLS.has(tool)) {
    return { valid: true, tx, ty, snapped: false };
  }

  return { valid: true, tx, ty, snapped: false };
}

export interface EditorCallbacks {
  onPlaytest: (level: LevelData) => void;
  onExitToMenu: () => void;
  onPlaySfx: (name: 'menu_move' | 'menu_confirm' | 'ring' | 'wall_break') => void;
}

const MINIMAP_W = 172;
const MINIMAP_H = 30;
const MINIMAP_X = SCREEN_WIDTH - MINIMAP_W - 6;
const MINIMAP_Y = SCREEN_HEIGHT - MINIMAP_H - 6;

export class LevelEditor {
  active = false;
  level: LevelData;
  camX = 0;
  camY = 200;
  activeTab: EditorTabId = 'terreno';
  tool: EditorToolId = 'grass';
  monitorKind: MonitorKind = 'ring';
  showGrid = true;

  hoverTx = -1;
  hoverTy = -1;
  private painting = false;
  private erasing = false;
  private panning = false;
  private scrubbingMinimap = false;
  private panStartX = 0;
  private panStartY = 0;
  private panCamStartX = 0;
  private panCamStartY = 0;
  private lastPaintedKey = '';
  private strokeSavedUndo = false;
  private boxDragging = false;
  private boxEraseMode = false;
  private boxStartTx = -1;
  private boxStartTy = -1;

  private undoStack: SonicLevelJSON[] = [];
  private redoStack: SonicLevelJSON[] = [];

  private toastText = '';
  private toastTimer = 0;

  private keys = new Set<string>();
  private toolbarEl: HTMLElement | null;
  private tabButtons = new Map<EditorTabId, HTMLButtonElement>();
  private toolButtons = new Map<EditorToolId, HTMLButtonElement>();
  private paletteRowEl: HTMLElement | null = null;
  private biomeBtn: HTMLButtonElement | null = null;
  private themeBtn: HTMLButtonElement | null = null;
  private waterBtn: HTMLButtonElement | null = null;
  private widthBtn: HTMLButtonElement | null = null;
  private undoBtn: HTMLButtonElement | null = null;
  private redoBtn: HTMLButtonElement | null = null;
  private statsSpan: HTMLSpanElement | null = null;
  private fileInput: HTMLInputElement | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: EditorCallbacks
  ) {
    this.level = loadCustomLevelFromStorage() ?? createBlankCustomLevel();
    this.toolbarEl = document.getElementById('editor-bar');
    this.buildToolbar();
    this.bindEvents();
  }

  open(sourceLevel?: LevelData): void {
    if (sourceLevel) {
      this.level = cloneLevelData(sourceLevel);
    }
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.active = true;
    this.camX = Math.max(0, Math.floor(this.level.spawnX - 120));
    this.camY = Math.max(
      0,
      Math.min(this.level.terrain.pixelHeight - SCREEN_HEIGHT, Math.floor(this.level.spawnY - 140))
    );
    if (this.toolbarEl) this.toolbarEl.hidden = false;
    this.syncToolbarUI();
    this.showToast(`EDITOR: ${this.level.name} — F5 GIOCA • CTRL+Z ANNULLA`);
  }

  close(): void {
    this.active = false;
    this.painting = false;
    this.erasing = false;
    this.panning = false;
    this.scrubbingMinimap = false;
    this.boxDragging = false;
    this.keys.clear();
    if (this.toolbarEl) this.toolbarEl.hidden = true;
  }

  showToast(msg: string): void {
    this.toastText = msg;
    this.toastTimer = 150;
  }

  pushUndo(): void {
    this.undoStack.push(serializeLevel(this.level));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack.length = 0;
    this.syncToolbarUI();
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(serializeLevel(this.level));
    this.level = deserializeLevel(prev);
    this.clampCamera();
    this.syncToolbarUI();
    this.showToast('ANNULLATO (UNDO)');
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(serializeLevel(this.level));
    this.level = deserializeLevel(next);
    this.clampCamera();
    this.syncToolbarUI();
    this.showToast('RIPRISTINATO (REDO)');
    return true;
  }

  step(): void {
    if (!this.active) return;
    if (this.toastTimer > 0) this.toastTimer--;

    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 10 : 5;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) this.camX -= speed;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) this.camX += speed;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) this.camY -= speed;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) this.camY += speed;

    this.clampCamera();
  }

  private clampCamera(): void {
    const maxCamX = Math.max(0, this.level.terrain.pixelWidth - SCREEN_WIDTH);
    const maxCamY = Math.max(0, this.level.terrain.pixelHeight - SCREEN_HEIGHT);
    this.camX = Math.max(0, Math.min(maxCamX, this.camX));
    this.camY = Math.max(0, Math.min(maxCamY, this.camY));
  }

  private buildToolbar(): void {
    if (!this.toolbarEl) return;
    this.toolbarEl.innerHTML = '';

    const makeBtn = (label: string, cls: string, onClick: () => void, title = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ed-btn ${cls}`;
      b.textContent = label;
      if (title) b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };

    // Row 1: Primary Actions + Undo/Redo + Templates + Theme/Water
    const rowTop = document.createElement('div');
    rowTop.className = 'ed-row';

    rowTop.appendChild(
      makeBtn(
        '▶ PLAYTEST (F5)',
        'ed-play',
        () => {
          this.callbacks.onPlaySfx('menu_confirm');
          this.callbacks.onPlaytest(cloneLevelData(this.level));
        },
        'Prova subito questo livello!'
      )
    );

    this.undoBtn = makeBtn('↶', 'ed-tpl', () => {
      if (this.undo()) this.callbacks.onPlaySfx('menu_move');
    }, 'Annulla (Ctrl+Z)');
    this.redoBtn = makeBtn('↷', 'ed-tpl', () => {
      if (this.redo()) this.callbacks.onPlaySfx('menu_move');
    }, 'Ripristina (Ctrl+Y)');
    rowTop.appendChild(this.undoBtn);
    rowTop.appendChild(this.redoBtn);

    rowTop.appendChild(
      makeBtn('💾 SALVA', 'ed-act', () => {
        const ok = saveCustomLevelToStorage(this.level);
        this.callbacks.onPlaySfx('ring');
        this.showToast(ok ? 'SALVATO IN CUSTOM LEVEL!' : 'ERRORE SALVATAGGIO');
      })
    );
    rowTop.appendChild(
      makeBtn('⬇ JSON', 'ed-act', () => {
        const data = JSON.stringify(serializeLevel(this.level), null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.level.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.sonic.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast('LIVELLO ESPORTATO (.JSON)!');
      })
    );

    const fileIn = document.createElement('input');
    fileIn.type = 'file';
    fileIn.accept = '.json,application/json';
    fileIn.hidden = true;
    fileIn.addEventListener('change', () => {
      const f = fileIn.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as SonicLevelJSON;
          if (!parsed || parsed.version !== 1) throw new Error('bad version');
          this.pushUndo();
          this.level = deserializeLevel(parsed);
          this.camX = Math.max(0, Math.floor(this.level.spawnX - 100));
          this.clampCamera();
          this.syncToolbarUI();
          this.callbacks.onPlaySfx('menu_confirm');
          this.showToast(`IMPORTATO: ${this.level.name}`);
        } catch {
          this.showToast('JSON NON VALIDO!');
        }
      };
      reader.readAsText(f);
      fileIn.value = '';
    });
    this.fileInput = fileIn;
    this.toolbarEl.appendChild(fileIn);

    rowTop.appendChild(makeBtn('⬆ JSON', 'ed-act', () => this.fileInput?.click(), 'Importa .sonic.json'));
    rowTop.appendChild(
      makeBtn(
        '🔗 LINK',
        'ed-act',
        () => {
          void encodeLevelToShareCode(serializeLevel(this.level)).then((code) => {
            try {
              window.location.hash = `level=${code}`;
            } catch {
              // ignore hash restriction
            }
            const shareUrl = window.location.href;
            if (navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(shareUrl).catch(() => {});
            }
            this.callbacks.onPlaySfx('ring');
            this.showToast(`LINK LIVELLO COPIATO! (${code.length} CAR.)`);
          });
        },
        'Genera e copia un link condivisibile (#level=...) del tuo livello!'
      )
    );
    rowTop.appendChild(
      makeBtn('ACT 1', 'ed-tpl', () => {
        this.pushUndo();
        this.level = buildEmeraldCoastAct1();
        this.camX = 0;
        this.clampCamera();
        this.syncToolbarUI();
        this.showToast('CARICATO TEMPLATE ACT 1');
      })
    );
    rowTop.appendChild(
      makeBtn('ACT 2', 'ed-tpl', () => {
        this.pushUndo();
        this.level = buildEmeraldCoastAct2();
        this.camX = 0;
        this.clampCamera();
        this.syncToolbarUI();
        this.showToast('CARICATO TEMPLATE ACT 2 (TRAMONTO + ACQUA)');
      })
    );
    rowTop.appendChild(
      makeBtn('RUINS 1', 'ed-tpl', () => {
        this.pushUndo();
        this.level = buildHydroRuinsAct1();
        this.camX = 0;
        this.clampCamera();
        this.syncToolbarUI();
        this.showToast('CARICATO TEMPLATE HYDRO RUINS ACT 1!');
      })
    );
    rowTop.appendChild(
      makeBtn('RUINS 2', 'ed-tpl', () => {
        this.pushUndo();
        this.level = buildHydroRuinsAct2();
        this.camX = 0;
        this.clampCamera();
        this.syncToolbarUI();
        this.showToast('CARICATO TEMPLATE HYDRO RUINS ACT 2 (WATER SKIM + POSEIDON)!');
      })
    );
    rowTop.appendChild(
      makeBtn('NUOVO', 'ed-tpl', () => {
        this.pushUndo();
        this.level = createBlankCustomLevel();
        this.camX = 0;
        this.clampCamera();
        this.syncToolbarUI();
        this.showToast('NUOVO LIVELLO VUOTO PRONTO');
      })
    );

    this.biomeBtn = makeBtn('🌴 EMERALD', 'ed-tpl', () => {
      this.pushUndo();
      const nextBiome = this.level.biome === 'ruins' ? 'emerald' : 'ruins';
      this.level.biome = nextBiome;
      this.level.zoneName = nextBiome === 'ruins' ? 'HYDRO RUINS' : 'CUSTOM COAST';
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
      this.showToast(nextBiome === 'ruins' ? 'BIOMA: HYDRO RUINS (TEMPIO)' : 'BIOMA: EMERALD COAST');
    }, 'Cambia bioma grafico (Emerald Coast / Hydro Ruins)');
    rowTop.appendChild(this.biomeBtn);

    this.themeBtn = makeBtn('☀ MATTINA', 'ed-tpl', () => {
      this.pushUndo();
      this.level.theme = this.level.theme === 'sunset' ? 'morning' : 'sunset';
      this.level.actNumber = this.level.theme === 'sunset' ? 2 : 1;
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
    });
    rowTop.appendChild(this.themeBtn);

    this.waterBtn = makeBtn('💧 ACQUA: OFF', 'ed-tpl', () => {
      this.pushUndo();
      this.level.waterLevelY = this.level.waterLevelY ? undefined : 33 * TILE_SIZE;
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
      this.showToast(this.level.waterLevelY ? 'ACQUA ATTIVA A TY=33' : 'ACQUA DISATTIVATA');
    });
    rowTop.appendChild(this.waterBtn);

    this.widthBtn = makeBtn('📏 W:200', 'ed-tpl', () => {
      const curW = this.level.terrain.width;
      const nextW = curW < 240 ? 260 : curW < 320 ? 340 : 180;
      this.pushUndo();
      this.level = resizeLevelWidth(this.level, nextW);
      this.clampCamera();
      this.syncToolbarUI();
      this.callbacks.onPlaySfx('menu_move');
      this.showToast(`LARGHEZZA MAPPA: ${nextW} TILE (${nextW * TILE_SIZE}px)`);
    }, 'Ridimensiona larghezza mappa (180 / 260 / 340 tile)');
    rowTop.appendChild(this.widthBtn);

    rowTop.appendChild(
      makeBtn('GRIGLIA', 'ed-tpl', () => {
        this.showGrid = !this.showGrid;
      })
    );
    rowTop.appendChild(
      makeBtn('✕ MENU', 'ed-exit', () => {
        this.callbacks.onPlaySfx('menu_move');
        this.callbacks.onExitToMenu();
      })
    );
    this.toolbarEl.appendChild(rowTop);

    // Row 2: Category Tabs + Active Tab Tools + Live Object Counter
    const rowTabs = document.createElement('div');
    rowTabs.className = 'ed-row';

    for (const tab of TABS) {
      const tb = makeBtn(tab.label, 'ed-tab', () => {
        this.activeTab = tab.id;
        // Select first tool in tab if current tool isn't in this tab
        if (!tab.tools.some((x) => x.id === this.tool)) {
          this.tool = tab.tools[0].id;
        }
        this.renderPaletteTools();
        this.syncToolbarUI();
        this.callbacks.onPlaySfx('menu_move');
      });
      this.tabButtons.set(tab.id, tb);
      rowTabs.appendChild(tb);
    }

    const sep = document.createElement('span');
    sep.className = 'ed-sep';
    sep.textContent = '|';
    rowTabs.appendChild(sep);

    const palWrap = document.createElement('div');
    palWrap.className = 'ed-row';
    palWrap.style.flex = '1 1 auto';
    this.paletteRowEl = palWrap;
    rowTabs.appendChild(palWrap);

    const stats = document.createElement('span');
    stats.className = 'ed-stats';
    this.statsSpan = stats;
    rowTabs.appendChild(stats);

    this.toolbarEl.appendChild(rowTabs);
    this.renderPaletteTools();
  }

  private renderPaletteTools(): void {
    if (!this.paletteRowEl) return;
    this.paletteRowEl.innerHTML = '';
    this.toolButtons.clear();

    const tab = TABS.find((t) => t.id === this.activeTab) ?? TABS[0];
    for (const t of tab.tools) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-btn ed-tool';
      btn.textContent = t.label;
      btn.title = t.title;
      btn.addEventListener('click', () => {
        if (t.id === 'monitor' && this.tool === 'monitor') {
          const nextIdx = (MONITOR_CYCLE.indexOf(this.monitorKind) + 1) % MONITOR_CYCLE.length;
          this.monitorKind = MONITOR_CYCLE[nextIdx];
        }
        this.tool = t.id;
        this.syncToolbarUI();
        this.callbacks.onPlaySfx('menu_move');
      });
      this.toolButtons.set(t.id, btn);
      this.paletteRowEl.appendChild(btn);
    }
  }

  private syncToolbarUI(): void {
    for (const [id, btn] of this.tabButtons.entries()) {
      btn.classList.toggle('active', id === this.activeTab);
    }
    for (const [id, btn] of this.toolButtons.entries()) {
      btn.classList.toggle('active', id === this.tool);
      if (id === 'monitor') {
        btn.textContent = `TV:${this.monitorKind.slice(0, 4).toUpperCase()}`;
      }
    }
    if (this.biomeBtn) {
      this.biomeBtn.textContent = this.level.biome === 'ruins' ? '🏛 RUINS' : '🌴 EMERALD';
    }
    if (this.themeBtn) {
      this.themeBtn.textContent = this.level.theme === 'sunset' ? '🌅 TRAMONTO' : '☀ MATTINA';
    }
    if (this.waterBtn) {
      this.waterBtn.textContent = this.level.waterLevelY ? '💧 ACQUA: ON' : '💧 ACQUA: OFF';
    }
    if (this.widthBtn) {
      this.widthBtn.textContent = `📏 W:${this.level.terrain.width}`;
    }
    if (this.undoBtn) this.undoBtn.disabled = this.undoStack.length === 0;
    if (this.redoBtn) this.redoBtn.disabled = this.redoStack.length === 0;
    if (this.statsSpan) {
      const o = this.level.objects;
      const totalObjs =
        o.rings.length +
        o.monitors.length +
        o.springs.length +
        o.enemies.length +
        o.collapsingLedges.length +
        o.swingingPlatforms.length;
      this.statsSpan.textContent = `R:${o.rings.length} TV:${o.monitors.length} NEM:${o.enemies.length} TOT:${totalObjs}`;
    }
  }

  private canvasToScreen(clientX: number, clientY: number): { sx: number; sy: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SCREEN_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SCREEN_HEIGHT,
    };
  }

  private canvasToWorld(clientX: number, clientY: number): { sx: number; sy: number; wx: number; wy: number; tx: number; ty: number } {
    const { sx, sy } = this.canvasToScreen(clientX, clientY);
    const wx = sx + this.camX;
    const wy = sy + this.camY;
    return {
      sx,
      sy,
      wx,
      wy,
      tx: Math.floor(wx / TILE_SIZE),
      ty: Math.floor(wy / TILE_SIZE),
    };
  }

  private isInsideMinimap(sx: number, sy: number): boolean {
    return sx >= MINIMAP_X && sx <= MINIMAP_X + MINIMAP_W && sy >= MINIMAP_Y && sy <= MINIMAP_Y + MINIMAP_H;
  }

  private scrubMinimapTo(sx: number, sy: number): void {
    const txRatio = Math.max(0, Math.min(1, (sx - MINIMAP_X) / MINIMAP_W));
    const tyRatio = Math.max(0, Math.min(1, (sy - MINIMAP_Y) / MINIMAP_H));
    this.camX = txRatio * this.level.terrain.pixelWidth - SCREEN_WIDTH / 2;
    this.camY = tyRatio * this.level.terrain.pixelHeight - SCREEN_HEIGHT / 2;
    this.clampCamera();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
        e.preventDefault();
        this.redo();
        return;
      }
      if (e.code === 'F5') {
        e.preventDefault();
        this.callbacks.onPlaySfx('menu_confirm');
        this.callbacks.onPlaytest(cloneLevelData(this.level));
        return;
      }
      if (e.code === 'KeyG') {
        this.showGrid = !this.showGrid;
        return;
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return;
        e.preventDefault();
        this.camX += (e.deltaY !== 0 ? e.deltaY : e.deltaX) * 0.5;
        this.clampCamera();
      },
      { passive: false }
    );

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      const pos = this.canvasToWorld(e.clientX, e.clientY);
      this.hoverTx = pos.tx;
      this.hoverTy = pos.ty;
      this.lastPaintedKey = '';
      this.strokeSavedUndo = false;

      // Interactive Minimap click/scrub!
      if (e.button === 0 && this.isInsideMinimap(pos.sx, pos.sy)) {
        this.scrubbingMinimap = true;
        this.scrubMinimapTo(pos.sx, pos.sy);
        return;
      }

      if (e.button === 1) {
        this.panning = true;
        this.panStartX = e.clientX;
        this.panStartY = e.clientY;
        this.panCamStartX = this.camX;
        this.panCamStartY = this.camY;
        return;
      }

      if (this.tool === 'box_fill' && (e.button === 0 || e.button === 2)) {
        this.boxDragging = true;
        this.boxEraseMode = e.button === 2;
        this.boxStartTx = pos.tx;
        this.boxStartTy = pos.ty;
        return;
      }

      if (e.button === 2 || this.tool === 'erase') {
        this.erasing = true;
        this.ensureStrokeUndo();
        this.eraseAt(pos.tx, pos.ty, pos.wx, pos.wy);
      } else if (e.button === 0) {
        this.painting = true;
        this.applyToolAt(pos.tx, pos.ty, true);
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      if (this.scrubbingMinimap) {
        const { sx, sy } = this.canvasToScreen(e.clientX, e.clientY);
        this.scrubMinimapTo(sx, sy);
        return;
      }
      if (this.panning) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = SCREEN_WIDTH / Math.max(1, rect.width);
        const scaleY = SCREEN_HEIGHT / Math.max(1, rect.height);
        this.camX = this.panCamStartX - (e.clientX - this.panStartX) * scaleX;
        this.camY = this.panCamStartY - (e.clientY - this.panStartY) * scaleY;
        this.clampCamera();
        return;
      }

      const pos = this.canvasToWorld(e.clientX, e.clientY);
      this.hoverTx = pos.tx;
      this.hoverTy = pos.ty;

      if (this.boxDragging) return;

      if (this.erasing) {
        this.eraseAt(pos.tx, pos.ty, pos.wx, pos.wy);
      } else if (this.painting) {
        this.applyToolAt(pos.tx, pos.ty, false);
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.boxDragging) {
        this.boxDragging = false;
        this.pushUndo();
        const count = applyBoxFill(
          this.level,
          this.boxStartTx,
          this.boxStartTy,
          this.hoverTx,
          this.hoverTy,
          this.boxEraseMode
        );
        this.syncToolbarUI();
        if (count > 0) {
          this.callbacks.onPlaySfx(this.boxEraseMode ? 'wall_break' : 'menu_confirm');
          this.showToast(
            this.boxEraseMode ? `AREA SVUOTATA (${count} TILE)` : `BOX RIEMPITO (${count} TILE)`
          );
        }
      }
      this.painting = false;
      this.erasing = false;
      this.panning = false;
      this.scrubbingMinimap = false;
      this.lastPaintedKey = '';
      this.strokeSavedUndo = false;
    });
  }

  private ensureStrokeUndo(): void {
    if (!this.strokeSavedUndo) {
      this.pushUndo();
      this.strokeSavedUndo = true;
    }
  }

  private isDragPaintTool(t: EditorToolId): boolean {
    return (
      t === 'grass' ||
      t === 'dirt' ||
      t === 'platform' ||
      t === 'slope45_up' ||
      t === 'slope45_down' ||
      t === 'slope26_up' ||
      t === 'slope26_down' ||
      t === 'ring' ||
      t === 'erase'
    );
  }

  private rebuildLoops(): void {
    const t = this.level.terrain;
    t.planeA.fill(TILE.EMPTY);
    t.planeB.fill(TILE.EMPTY);
    t.fgOverlay.fill(TILE.EMPTY);
    t.switchers.length = 0;
    for (const l of this.level.loops ?? []) {
      t.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);
    }
  }

  private fillDirtBelow(tx: number, startTy: number): void {
    const t = this.level.terrain;
    for (let ty = startTy + 1; ty < t.height; ty++) {
      if (t.solid[ty * t.width + tx] === TILE.EMPTY) {
        t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
      }
    }
  }

  private applyToolAt(rawTx: number, rawTy: number, isClick: boolean): void {
    if (!isClick && !this.isDragPaintTool(this.tool)) return;

    const check = validateEditorPlacement(this.level, this.tool, rawTx, rawTy);
    if (!check.valid) {
      if (isClick && check.reason) {
        this.showToast(check.reason);
      }
      return;
    }

    const tx = check.tx;
    const ty = check.ty;
    const key = `${this.tool}:${tx}:${ty}`;
    if (key === this.lastPaintedKey) return;
    this.lastPaintedKey = key;

    this.ensureStrokeUndo();

    const t = this.level.terrain;
    const cx = tx * TILE_SIZE + 8;
    const cy = ty * TILE_SIZE + 8;
    const floorY = (ty + 1) * TILE_SIZE;
    const objs = this.level.objects;

    switch (this.tool) {
      case 'grass':
        t.setTile(tx, ty, TILE.GRASS_FLAT, 'solid');
        this.fillDirtBelow(tx, ty);
        break;
      case 'dirt':
        t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
        break;
      case 'platform':
        t.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
        break;
      case 'slope45_up':
        t.setTile(tx, ty, TILE.SLOPE_45_UP, 'solid');
        this.fillDirtBelow(tx, ty);
        break;
      case 'slope45_down':
        t.setTile(tx, ty, TILE.SLOPE_45_DOWN, 'solid');
        this.fillDirtBelow(tx, ty);
        break;
      case 'slope26_up':
        t.setTile(tx, ty, TILE.SLOPE_26_UP_A, 'solid');
        this.fillDirtBelow(tx, ty);
        if (t.inBounds(tx + 1, ty)) {
          t.setTile(tx + 1, ty, TILE.SLOPE_26_UP_B, 'solid');
          this.fillDirtBelow(tx + 1, ty);
        }
        break;
      case 'slope26_down':
        t.setTile(tx, ty, TILE.SLOPE_26_DOWN_A, 'solid');
        this.fillDirtBelow(tx, ty);
        if (t.inBounds(tx + 1, ty)) {
          t.setTile(tx + 1, ty, TILE.SLOPE_26_DOWN_B, 'solid');
          this.fillDirtBelow(tx + 1, ty);
        }
        break;
      case 'loop360': {
        this.level.loops = this.level.loops ?? [];
        for (let lx = tx - 10; lx <= tx + 10; lx++) {
          if (t.inBounds(lx, ty)) {
            t.setTile(lx, ty, TILE.GRASS_FLAT, 'solid');
            this.fillDirtBelow(lx, ty);
          }
        }
        this.level.loops.push({ centerTx: tx, bottomFloorTy: ty, radiusTiles: 8 });
        this.rebuildLoops();
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast('LOOP 360° STAMPATO!');
        break;
      }
      case 'ring':
        if (!objs.rings.some((r) => Math.hypot(r.x - cx, r.y - cy) < 12)) {
          objs.addRing(cx, cy);
        }
        break;
      case 'ring_row':
        objs.addRingLine(cx, cy, 5, 22, 0);
        this.callbacks.onPlaySfx('ring');
        break;
      case 'giant_ring':
        objs.giantRings = [{ x: cx, y: cy, collected: false, flashTimer: 0 }];
        this.callbacks.onPlaySfx('menu_confirm');
        this.showToast('GIANT RING SPOSTATO (MAX 1 PER LIVELLO)');
        break;
      case 'spring_up':
        objs.springs.push({ x: cx, y: floorY, dir: 'up', color: 'red', animTimer: 0 });
        break;
      case 'spring_diag':
        objs.springs.push({ x: cx, y: floorY, dir: 'up_right', color: 'red', animTimer: 0 });
        break;
      case 'dash_pad':
        objs.dashPads.push({ x: cx, y: floorY, dir: 1, cooldown: 0 });
        break;
      case 'bumper':
        objs.addBumper(cx, cy);
        break;
      case 'push_block':
        objs.addPushBlock(cx, floorY);
        break;
      case 'monitor':
        objs.monitors.push({ x: cx, y: floorY, kind: this.monitorKind, broken: false });
        break;
      case 'bridge':
        objs.addBridge(tx * TILE_SIZE, ty * TILE_SIZE, 12);
        this.showToast('PONTE FISICO (12 TRONCHI) POSIZIONATO');
        break;
      case 'collapsing':
        objs.addCollapsingLedge(cx, ty * TILE_SIZE, 64);
        this.showToast('PIATTAFORMA CROLLANTE POSIZIONATA');
        break;
      case 'swing':
        objs.addSwingingPlatform(cx, ty * TILE_SIZE, 5, 1.0, 0.032, 0);
        this.showToast('PIATTAFORMA A PENDOLO POSIZIONATA');
        break;
      case 'speed_tube':
        objs.speedTubes.push({ x: cx, y: cy, w: 96, h: 40, exitDir: 1, boostSpeed: 12.5 });
        this.showToast('ZONA TUNNEL S-TUBE POSIZIONATA');
        break;
      case 'air_bubbler':
        objs.airBubblers.push({ x: cx, y: floorY, timer: 0 });
        break;
      case 'breakable_wall':
        objs.breakableWalls.push({ x: cx, y: floorY, broken: false });
        break;
      case 'rock':
        objs.rocks.push({ x: cx, y: floorY });
        break;
      case 'spikes':
        objs.spikes.push({ x: cx, y: floorY });
        break;
      case 'motobug':
        objs.enemies.push({
          x: cx,
          y: floorY - 14,
          startX: cx,
          startY: floorY - 14,
          vx: -1.0,
          patrolRange: 48,
          kind: 'motobug',
          alive: true,
          phase: 0,
        });
        break;
      case 'crabmeat':
        objs.enemies.push({
          x: cx,
          y: floorY - 15,
          startX: cx,
          startY: floorY - 15,
          vx: -0.7,
          patrolRange: 42,
          kind: 'crabmeat',
          alive: true,
          phase: 0,
        });
        break;
      case 'buzzbomber':
        objs.enemies.push({
          x: cx,
          y: cy,
          startX: cx,
          startY: cy,
          vx: -1.2,
          patrolRange: 56,
          kind: 'buzzbomber',
          alive: true,
          phase: 0,
        });
        break;
      case 'chopper':
        objs.enemies.push({
          x: cx,
          y: floorY,
          startX: cx,
          startY: floorY,
          vx: 0,
          vy: -7.0,
          patrolRange: 0,
          kind: 'chopper',
          alive: true,
          phase: 0,
        });
        break;
      case 'coconuts':
        objs.enemies.push({
          x: cx,
          y: cy,
          startX: cx,
          startY: cy,
          vx: 0,
          vy: 0.75,
          patrolRange: 34,
          kind: 'coconuts',
          alive: true,
          phase: 0,
        });
        break;
      case 'newtron':
        objs.enemies.push({
          x: cx,
          y: floorY - 19,
          startX: cx,
          startY: floorY - 19,
          vx: 0,
          patrolRange: 0,
          kind: 'newtron',
          alive: true,
          phase: 0,
          cloakAlpha: 0.25,
        });
        break;
      case 'sol':
        objs.enemies.push({
          x: cx,
          y: cy,
          startX: cx,
          startY: cy,
          vx: -0.9,
          patrolRange: 52,
          kind: 'sol',
          alive: true,
          phase: 0,
        });
        break;
      case 'masher':
        objs.enemies.push({
          x: cx,
          y: floorY,
          startX: cx,
          startY: floorY,
          vx: 0,
          vy: -6.8,
          patrolRange: 0,
          kind: 'masher',
          alive: true,
          phase: 0,
        });
        break;
      case 'checkpoint':
        objs.checkpoints.push({ x: cx, y: floorY, activated: false });
        break;
      case 'signpost':
        objs.signpost = { x: cx, y: floorY, groundY: floorY, triggered: false, spinTimer: 0 };
        this.showToast('CARTELLO FINE LIVELLO SPOSTATO');
        break;
      case 'palm':
        objs.scenery.push({ x: cx, y: floorY, kind: 'palm' });
        break;
      case 'ruins_pillar':
        objs.scenery.push({ x: cx, y: floorY, kind: 'ruins_pillar' });
        break;
      case 'waterfall':
        objs.scenery.push({ x: cx, y: floorY, kind: 'waterfall' });
        break;
      case 'spawn':
        this.level.spawnX = cx;
        this.level.spawnY = floorY - 22;
        this.showToast('PUNTO DI PARTENZA SPOSTATO');
        break;
    }

    this.syncToolbarUI();
  }

  private eraseAt(tx: number, ty: number, wx: number, wy: number): void {
    const t = this.level.terrain;
    if (t.inBounds(tx, ty)) {
      t.setTile(tx, ty, TILE.EMPTY, 'solid');
    }

    const objs = this.level.objects;
    const rad = 20;
    objs.rings = objs.rings.filter((r) => Math.hypot(r.x - wx, r.y - wy) > rad);
    objs.giantRings = objs.giantRings.filter((g) => Math.hypot(g.x - wx, g.y - wy) > 32);
    objs.springs = objs.springs.filter((s) => Math.hypot(s.x - wx, s.y - 12 - wy) > rad);
    objs.dashPads = objs.dashPads.filter((d) => Math.hypot(d.x - wx, d.y - 6 - wy) > rad + 4);
    objs.bumpers = objs.bumpers.filter((b) => Math.hypot(b.x - wx, b.y - wy) > rad + 2);
    objs.pushBlocks = objs.pushBlocks.filter((p) => Math.hypot(p.x - wx, p.y - 16 - wy) > rad + 4);
    objs.monitors = objs.monitors.filter((m) => Math.hypot(m.x - wx, m.y - 15 - wy) > rad);
    objs.rocks = objs.rocks.filter((r) => Math.hypot(r.x - wx, r.y - 14 - wy) > rad + 4);
    objs.breakableWalls = objs.breakableWalls.filter((w) => Math.hypot(w.x - wx, w.y - 32 - wy) > rad + 12);
    objs.spikes = objs.spikes.filter((s) => Math.hypot(s.x - wx, s.y - 16 - wy) > rad);
    objs.checkpoints = objs.checkpoints.filter((c) => Math.hypot(c.x - wx, c.y - 24 - wy) > rad + 6);
    objs.enemies = objs.enemies.filter((e) => Math.hypot(e.x - wx, e.y - wy) > rad + 4);
    objs.scenery = objs.scenery.filter((sc) => Math.hypot(sc.x - wx, sc.y - 24 - wy) > rad + 8);
    objs.collapsingLedges = objs.collapsingLedges.filter((cl) => !(Math.abs(cl.x - wx) < cl.width / 2 + 4 && Math.abs(cl.y - wy) < 20));
    objs.swingingPlatforms = objs.swingingPlatforms.filter(
      (sw) => Math.hypot(sw.pivotX - wx, sw.pivotY - wy) > 22 && Math.hypot(sw.x - wx, sw.y - wy) > 26
    );
    objs.speedTubes = objs.speedTubes.filter((tb) => !(Math.abs(tb.x - wx) < tb.w / 2 && Math.abs(tb.y - wy) < tb.h / 2));
    objs.airBubblers = objs.airBubblers.filter((ab) => Math.hypot(ab.x - wx, ab.y - wy) > rad);
    objs.bridges = objs.bridges.filter((b) => !(wx >= b.x - 4 && wx <= b.x + b.logCount * 16 + 4 && Math.abs(wy - b.y) < 18));

    if (this.level.loops && this.level.loops.length > 0) {
      const prevLen = this.level.loops.length;
      this.level.loops = this.level.loops.filter((l) => {
        const lcx = l.centerTx * TILE_SIZE;
        const lcy = (l.bottomFloorTy - l.radiusTiles) * TILE_SIZE;
        return Math.hypot(lcx - wx, lcy - wy) > 44 && Math.hypot(lcx - wx, l.bottomFloorTy * TILE_SIZE - wy) > 26;
      });
      if (this.level.loops.length !== prevLen) {
        this.rebuildLoops();
        this.callbacks.onPlaySfx('wall_break');
        this.showToast('LOOP 360° RIMOSSO');
      }
    }
    this.syncToolbarUI();
  }

  private renderGhostSprite(
    ctx: CanvasRenderingContext2D,
    atlas: SpriteAtlas,
    check: PlacementCheck,
    camX: number,
    camY: number,
    tick: number
  ): void {
    const gx = check.tx * TILE_SIZE - camX;
    const gy = check.ty * TILE_SIZE - camY;
    const cx = gx + 8;
    const cy = gy + 8;
    const floorY = gy + TILE_SIZE;

    ctx.save();
    ctx.globalAlpha = check.valid ? 0.68 : 0.35;

    switch (this.tool) {
      case 'loop360':
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(gx, gy - 8 * TILE_SIZE, 7.5 * TILE_SIZE, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'bridge':
        ctx.fillStyle = 'rgba(255, 210, 64, 0.45)';
        ctx.fillRect(gx, gy, 12 * TILE_SIZE, 12);
        break;
      case 'collapsing':
        atlas.draw(ctx, 'spr_collapsing_floor', 0, cx, gy);
        break;
      case 'swing':
        ctx.strokeStyle = '#ffd820';
        ctx.beginPath();
        ctx.moveTo(cx, gy);
        ctx.lineTo(cx, gy + 5 * 16);
        ctx.stroke();
        atlas.draw(
          ctx,
          this.level.biome === 'ruins' ? 'spr_platform_swing_tsz_platform' : 'spr_platform_swing_ghz_platform',
          0,
          cx,
          gy + 5 * 16
        );
        break;
      case 'speed_tube':
        ctx.fillStyle = 'rgba(56, 232, 255, 0.35)';
        ctx.fillRect(cx - 48, cy - 20, 96, 40);
        ctx.strokeStyle = '#38e8ff';
        ctx.strokeRect(cx - 48, cy - 20, 96, 40);
        break;
      case 'ring':
        atlas.draw(ctx, 'spr_ring', Math.floor(tick / 8) % 4, cx, cy);
        break;
      case 'ring_row':
        for (let i = 0; i < 5; i++) atlas.draw(ctx, 'spr_ring', Math.floor(tick / 8) % 4, cx + i * 22, cy);
        break;
      case 'giant_ring':
        atlas.draw(ctx, 'spr_giant_ring', Math.floor(tick / 8) % 4, cx, cy);
        break;
      case 'monitor':
        atlas.draw(ctx, 'spr_item_box', 0, cx, floorY - 15);
        atlas.draw(ctx, 'spr_item_card', MONITOR_CARD_FRAME[this.monitorKind], cx, floorY - 19);
        break;
      case 'dash_pad':
        atlas.draw(ctx, 'spr_dash_pad', Math.floor(tick / 4) % 4, cx, floorY);
        break;
      case 'bumper':
        atlas.draw(ctx, 'spr_bumper', 0, cx, cy);
        break;
      case 'push_block':
        atlas.draw(
          ctx,
          this.level.biome === 'ruins' ? 'spr_pushable_block_tsz' : 'spr_pushable_block',
          0,
          cx,
          floorY - 16
        );
        break;
      case 'spring_up':
        atlas.draw(ctx, 'spr_spring_v_red', 0, cx, floorY - 8);
        break;
      case 'spring_diag':
        atlas.draw(ctx, 'spr_spring_d_red', 0, cx, floorY - 14);
        break;
      case 'rock':
        atlas.draw(ctx, 'spr_rock_ghz', 0, cx, floorY - 16);
        break;
      case 'spikes':
        atlas.draw(ctx, 'spr_spikes_v', 0, cx, floorY - 16);
        break;
      case 'breakable_wall':
        atlas.draw(
          ctx,
          this.level.biome === 'ruins' ? 'spr_breakable_wall_tsz' : 'spr_breakable_wall_ghz',
          this.level.biome === 'ruins' ? 0 : 1,
          cx,
          floorY - 32
        );
        break;
      case 'checkpoint':
        atlas.draw(ctx, 'spr_star_post', 0, cx, floorY - 24);
        break;
      case 'signpost':
        atlas.draw(ctx, 'spr_sign_post_sonic', 0, cx, floorY - 24);
        break;
      case 'motobug':
        atlas.draw(ctx, 'spr_moto_bug', 0, cx, floorY - 14);
        break;
      case 'crabmeat':
        atlas.draw(ctx, 'spr_crabmeat_idle', 0, cx, floorY - 15);
        break;
      case 'buzzbomber':
        atlas.draw(ctx, 'spr_buzz_bomber_roam', 0, cx, cy);
        break;
      case 'chopper':
        atlas.draw(ctx, 'spr_chopper', 0, cx, floorY);
        break;
      case 'coconuts':
        atlas.draw(ctx, 'spr_coconuts', 0, cx, cy);
        break;
      case 'newtron':
        atlas.draw(ctx, 'spr_newtron_fire_green', 0, cx, floorY - 19);
        break;
      case 'sol':
        atlas.draw(ctx, 'spr_sol', 0, cx, cy);
        break;
      case 'masher':
        atlas.draw(ctx, 'spr_masher', 0, cx, floorY);
        break;
      case 'palm':
        atlas.draw(ctx, 'spr_palm_ehz', 0, cx, floorY);
        break;
      case 'ruins_pillar':
        atlas.draw(ctx, 'spr_ruins_pillar', 0, cx, floorY);
        break;
      case 'waterfall':
        atlas.draw(ctx, 'spr_waterfall', 0, cx, floorY - 144);
        break;
      case 'air_bubbler':
        atlas.draw(ctx, 'spr_air_bubbler', 0, cx, floorY - 8);
        break;
      case 'spawn':
        atlas.draw(ctx, 'spr_sonic_idle', 0, cx, floorY - 22);
        break;
    }

    // Crisp validity border (gold = OK, cyan = auto-snapped to floor, red X = forbidden inside solid!)
    ctx.globalAlpha = 1;
    ctx.strokeStyle = !check.valid ? '#ff3848' : check.snapped ? '#38e8ff' : '#ffd820';
    ctx.lineWidth = 1;
    ctx.strokeRect(gx + 0.5, gy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    if (!check.valid) {
      ctx.beginPath();
      ctx.moveTo(gx + 2, gy + 2);
      ctx.lineTo(gx + TILE_SIZE - 2, gy + TILE_SIZE - 2);
      ctx.moveTo(gx + TILE_SIZE - 2, gy + 2);
      ctx.lineTo(gx + 2, gy + TILE_SIZE - 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderMinimap(ctx: CanvasRenderingContext2D): void {
    const t = this.level.terrain;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 26, 0.86)';
    ctx.fillRect(MINIMAP_X, MINIMAP_Y, MINIMAP_W, MINIMAP_H);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.strokeRect(MINIMAP_X - 0.5, MINIMAP_Y - 0.5, MINIMAP_W + 1, MINIMAP_H + 1);

    const sx = MINIMAP_W / t.width;
    const sy = MINIMAP_H / t.height;

    // Water band on minimap
    if (this.level.waterLevelY !== undefined) {
      const wy = MINIMAP_Y + (this.level.waterLevelY / t.pixelHeight) * MINIMAP_H;
      ctx.fillStyle = 'rgba(32, 168, 255, 0.35)';
      ctx.fillRect(MINIMAP_X, wy, MINIMAP_W, MINIMAP_Y + MINIMAP_H - wy);
    }

    // Sampled terrain silhouette
    ctx.fillStyle = '#c87828';
    const stepX = Math.max(1, Math.floor(t.width / MINIMAP_W));
    for (let tx = 0; tx < t.width; tx += stepX) {
      for (let ty = 0; ty < t.height; ty += 2) {
        const id = t.solid[ty * t.width + tx];
        if (id !== TILE.EMPTY) {
          ctx.fillStyle = id === TILE.GRASS_FLAT || id === TILE.PLATFORM_GRASS ? '#38d840' : '#a85818';
          ctx.fillRect(MINIMAP_X + tx * sx, MINIMAP_Y + ty * sy, Math.max(1, stepX * sx), Math.max(1, 2 * sy));
        }
      }
    }

    // Loops as mini golden rings
    ctx.strokeStyle = '#ffd820';
    for (const l of this.level.loops ?? []) {
      ctx.beginPath();
      ctx.arc(MINIMAP_X + l.centerTx * sx, MINIMAP_Y + (l.bottomFloorTy - l.radiusTiles) * sy, 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Spawn (green) & Boss/Signpost (red/gold)
    ctx.fillStyle = '#40ff80';
    ctx.fillRect(MINIMAP_X + (this.level.spawnX / t.pixelWidth) * MINIMAP_W - 1, MINIMAP_Y + (this.level.spawnY / t.pixelHeight) * MINIMAP_H - 1, 3, 3);
    if (this.level.objects.boss) {
      const bx = (this.level.objects.boss.homeX / t.pixelWidth) * MINIMAP_W;
      ctx.fillStyle = '#ff3848';
      ctx.fillRect(MINIMAP_X + bx - 2, MINIMAP_Y + 6, 4, 4);
    }

    // Live camera viewport frame!
    const vx = MINIMAP_X + (this.camX / t.pixelWidth) * MINIMAP_W;
    const vy = MINIMAP_Y + (this.camY / t.pixelHeight) * MINIMAP_H;
    const vw = Math.max(8, (SCREEN_WIDTH / t.pixelWidth) * MINIMAP_W);
    const vh = Math.max(6, (SCREEN_HEIGHT / t.pixelHeight) * MINIMAP_H);
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(vx, vy, vw, vh);
    ctx.restore();
  }

  renderOverlay(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, tick: number): void {
    const camX = Math.floor(this.camX);
    const camY = Math.floor(this.camY);

    // 1. Subtle 16x16 snap grid
    if (this.showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 1;
      const offX = -(camX % TILE_SIZE);
      const offY = -(camY % TILE_SIZE);
      ctx.beginPath();
      for (let x = offX; x < SCREEN_WIDTH; x += TILE_SIZE) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, SCREEN_HEIGHT);
      }
      for (let y = offY; y < SCREEN_HEIGHT; y += TILE_SIZE) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(SCREEN_WIDTH, y + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Speed Tube zone indicators (visible only in editor)
    for (const tb of this.level.objects.speedTubes) {
      const tx = Math.floor(tb.x - tb.w / 2 - camX);
      const ty = Math.floor(tb.y - tb.h / 2 - camY);
      ctx.fillStyle = 'rgba(56, 232, 255, 0.22)';
      ctx.fillRect(tx, ty, tb.w, tb.h);
      ctx.strokeStyle = '#38e8ff';
      ctx.strokeRect(tx, ty, tb.w, tb.h);
      ctx.fillStyle = '#38e8ff';
      ctx.font = 'bold 7px "Courier New", monospace';
      ctx.fillText('S-TUBE >>', tx + 4, ty + 10);
    }

    // 3. Spawn point marker
    const spX = Math.floor(this.level.spawnX - camX);
    const spY = Math.floor(this.level.spawnY - camY);
    if (spX > -32 && spX < SCREEN_WIDTH + 32) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      atlas.draw(ctx, 'spr_sonic_idle', 0, spX, spY - 1);
      ctx.strokeStyle = '#40ff80';
      ctx.lineWidth = 1;
      ctx.strokeRect(spX - 11, spY - 21, 22, 40);
      ctx.fillStyle = '#081820';
      ctx.fillRect(spX - 18, spY - 31, 36, 9);
      ctx.fillStyle = '#40ff80';
      ctx.font = 'bold 7px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SPAWN', spX, spY - 24);
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // 4. Smart-snapped ghost sprite preview (or live Box Fill rectangle!)
    if (this.boxDragging && this.level.terrain.inBounds(this.hoverTx, this.hoverTy)) {
      const minX = Math.min(this.boxStartTx, this.hoverTx);
      const maxX = Math.max(this.boxStartTx, this.hoverTx);
      const minY = Math.min(this.boxStartTy, this.hoverTy);
      const maxY = Math.max(this.boxStartTy, this.hoverTy);
      const rx = minX * TILE_SIZE - camX;
      const ry = minY * TILE_SIZE - camY;
      const rw = (maxX - minX + 1) * TILE_SIZE;
      const rh = (maxY - minY + 1) * TILE_SIZE;
      ctx.save();
      ctx.fillStyle = this.boxEraseMode ? 'rgba(255, 56, 72, 0.25)' : 'rgba(255, 216, 32, 0.28)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = this.boxEraseMode ? '#ff3848' : '#ffd820';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px "Courier New", monospace';
      ctx.fillText(`${maxX - minX + 1}x${maxY - minY + 1}`, rx + 3, ry + 10);
      ctx.restore();
    } else if (this.level.terrain.inBounds(this.hoverTx, this.hoverTy)) {
      const check = validateEditorPlacement(this.level, this.tool, this.hoverTx, this.hoverTy);
      this.renderGhostSprite(ctx, atlas, check, camX, camY, tick);
    }

    // 5. Compact top-left HUD pill
    ctx.fillStyle = 'rgba(6, 12, 28, 0.84)';
    ctx.fillRect(6, 6, 226, 16);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.strokeRect(6, 6, 226, 16);
    ctx.font = 'bold 8px "Courier New", monospace';
    ctx.fillStyle = '#ffd820';
    ctx.fillText(`EDITOR [${this.tool.toUpperCase()}] TX:${this.hoverTx} TY:${this.hoverTy}`, 11, 17);

    // 6. Interactive Minimap Scrubber (bottom-right)
    this.renderMinimap(ctx);

    // 7. Bottom-left status toast
    if (this.toastTimer > 0) {
      const alpha = Math.min(1, this.toastTimer / 25);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(8, 18, 44, 0.92)';
      ctx.fillRect(6, SCREEN_HEIGHT - 24, 234, 16);
      ctx.strokeStyle = '#ffd820';
      ctx.strokeRect(6, SCREEN_HEIGHT - 24, 234, 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px "Courier New", monospace';
      ctx.fillText(this.toastText, 12, SCREEN_HEIGHT - 13);
      ctx.restore();
    }
  }
}
