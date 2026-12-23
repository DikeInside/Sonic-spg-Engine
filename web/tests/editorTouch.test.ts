import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../src/engine/constants';
import type { TileBlock } from '../src/engine/tileBlocks';
import { getBuiltinTileBlocks } from '../src/game/blockLibrary';
import { LevelEditor } from '../src/game/editor';
import editorSource from '../src/game/editor.ts?raw';
import { touchWords } from '../src/game/editorPreview';
import { createBlankCustomLevel, serializeLevel } from '../src/game/levelSerializer';

/** Quello che del vero `LevelEditor` serve guardare da fuori. */
interface EditorInside {
  level: ReturnType<typeof createBlankCustomLevel>;
  hoverTx: number;
  hoverTy: number;
  armStamp(block: TileBlock): void;
  undo(): void;
  camX: number;
  step(pad?: { left: boolean; right: boolean; up: boolean; down: boolean }): void;
  isBusy(): boolean;
  toastText: string;
}
type Listener = (e: unknown) => void;

describe('Editor: posare un blocco col dito', () => {
  const page = new Map<string, Listener[]>();
  const canvasOn = new Map<string, Listener[]>();
  const on = (map: Map<string, Listener[]>) => (type: string, cb: Listener) => map.set(type, [...(map.get(type) ?? []), cb]);
  let ed: EditorInside;

  beforeEach(() => {
    page.clear();
    canvasOn.clear();
    // Una pagina senza barra degli strumenti: restano la mappa e i gesti
    vi.stubGlobal('window', { addEventListener: on(page) });
    vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null, activeElement: null, body: {} });
    const canvas = {
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT,
      style: {},
      addEventListener: on(canvasOn),
      setPointerCapture: () => {},
      releasePointerCapture: () => {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: SCREEN_WIDTH, height: SCREEN_HEIGHT, right: SCREEN_WIDTH, bottom: SCREEN_HEIGHT }),
    };
    const callbacks = new Proxy({}, { get: () => () => {} });
    const editor = new LevelEditor(canvas as unknown as HTMLCanvasElement, callbacks as ConstructorParameters<typeof LevelEditor>[1]);
    editor.open(createBlankCustomLevel());
    ed = editor as unknown as EditorInside;
    ed.armStamp(getBuiltinTileBlocks()[0]);
  });
  afterEach(() => vi.unstubAllGlobals());

  /** `id` è il dito; il mouse è un altro tipo di puntatore. */
  function send(type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', x: number, y: number, pointerType = 'touch', pointerId = 1): void {
    const e = { clientX: x, clientY: y, button: 0, pointerId, pointerType, shiftKey: false, ctrlKey: false, preventDefault: () => {} };
    for (const cb of (type === 'pointerdown' ? canvasOn : page).get(type) ?? []) cb(e);
  }
  const map = () => JSON.stringify(serializeLevel(ed.level));

  it('l\'anteprima segue il dito e il blocco si posa dove lo si alza, una volta sola', () => {
    const before = map();
    send('pointerdown', 100, 60);
    const start = [ed.hoverTx, ed.hoverTy];
    expect(ed.level.terrain.inBounds(ed.hoverTx, ed.hoverTy)).toBe(true);
    send('pointermove', 100 + 4 * TILE_SIZE, 60 + 2 * TILE_SIZE);
    expect([ed.hoverTx, ed.hoverTy]).toEqual([start[0] + 4, start[1] + 2]);
    // Finché il dito è giù non si posa niente e un secondo dito non ruba il gesto
    send('pointerdown', 20, 20, 'touch', 2);
    send('pointerup', 20, 20, 'touch', 2);
    expect([ed.hoverTx, ed.hoverTy]).toEqual([start[0] + 4, start[1] + 2]);
    expect(map()).toBe(before);
    send('pointerup', 100 + 4 * TILE_SIZE, 60 + 2 * TILE_SIZE);
    const placed = map();
    expect(placed).not.toBe(before);
    // Alzato il dito l'anteprima sparisce, e il blocco resta pronto per un'altra posa
    expect([ed.hoverTx, ed.hoverTy, ed.isBusy()]).toEqual([-1, -1, false]);
    ed.undo();
    expect(map()).toBe(before);
    // Lo stesso posto col mouse, con un clic, dà lo stesso livello
    send('pointerdown', 100 + 4 * TILE_SIZE, 60 + 2 * TILE_SIZE, 'mouse');
    expect(map()).toBe(placed);
  });

  it('la croce sullo schermo sposta la vista, e il blocco resta sotto il dito fermo', () => {
    const pad = { left: false, right: true, up: false, down: false };
    const from = ed.camX;
    ed.step();
    expect(ed.camX).toBe(from);
    send('pointerdown', 100, 60);
    const start = ed.hoverTx;
    for (let f = 0; f < 16; f++) ed.step(pad);
    expect(ed.camX).toBe(from + 80);
    expect(ed.hoverTx).toBe(start + 5);
    const before = map();
    send('pointerup', 100, 60);
    expect(map()).not.toBe(before);
    for (let f = 0; f < 16; f++) ed.step({ ...pad, left: true, right: false });
    expect(ed.camX).toBe(from);
    expect(ed.hoverTx).toBe(-1);
  });

  it('alzato fuori dalla mappa, sulla minimappa, o col gesto interrotto dal telefono, non posa niente', () => {
    const before = map();
    send('pointerdown', 100, 60);
    send('pointermove', 100, -40);
    send('pointerup', 100, -40);
    expect(map()).toBe(before);
    send('pointerdown', 100, 60);
    send('pointermove', SCREEN_WIDTH - 40, SCREEN_HEIGHT - 20);
    expect([ed.hoverTx, ed.hoverTy]).toEqual([-1, -1]);
    send('pointerup', SCREEN_WIDTH - 40, SCREEN_HEIGHT - 20);
    expect(map()).toBe(before);
    send('pointerdown', 100, 60);
    send('pointercancel', 100, 60);
    expect(map()).toBe(before);
    expect([ed.hoverTx, ed.hoverTy, ed.isBusy()]).toEqual([-1, -1, false]);
  });

  it('gli avvisi nominano i pulsanti a chi usa il dito e i tasti a chi usa la tastiera o il mouse', () => {
    const poke = (type: string, e: object) => {
      for (const cb of page.get(type) ?? []) cb(e);
    };
    const place = (pointerType: string) => {
      poke('pointerdown', { pointerType });
      send('pointerdown', 100, 60, pointerType);
      send('pointerup', 100, 60, pointerType);
      return ed.toastText;
    };
    expect(place('touch')).toMatch(/POSATO • ↶ ANNULLA$/);
    expect(place('mouse')).toMatch(/POSATO • CTRL\+Z ANNULLA$/);
    expect(place('touch')).toContain('↶');
    // Tornato alla tastiera (Ctrl+S, per esempio), tornano i tasti
    poke('keydown', { code: 'KeyT', key: 't', target: null, preventDefault: () => {} });
    ed.armStamp(getBuiltinTileBlocks()[0]);
    expect(ed.toastText).toMatch(/ESC PER SMETTERE$/);
  });

  it('nessun avviso scritto nell\'editor lascia un tasto a chi non ha la tastiera', () => {
    const keys = /CTRL|\bESC\b|\bF\d\b|\((?:V|H|J|L|T|P)\)|\[ E \]|\bCLICCA|\bCANC\b|MAIUSC/;
    // Le frasi in maiuscolo del codice (i pulsanti cominciano con un simbolo)
    const phrases = [...editorSource.matchAll(/'([^'\n]*)'|`([^`\n]*)`/g)].map((m) => m[1] ?? m[2]);
    const notices = phrases.filter((t) => keys.test(t) && / /.test(t) && /^[A-Z$]/.test(t) && !/[a-z]/.test(t.replace(/\$\{[^}]*\}/g, '')));
    expect(notices.length).toBeGreaterThan(12);
    // Quella del blocco pronto col dito è un'altra frase, scelta quando si prepara
    expect(notices.filter((t) => keys.test(touchWords(t)))).toEqual(['CLICCA SULLA MAPPA PER POSARLO • ESC PER SMETTERE']);
  });
});
