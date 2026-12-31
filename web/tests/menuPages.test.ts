import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCREEN_WIDTH } from '../src/engine/constants';
import { DEMO_LEVELS } from '../src/game/demoLevels';
import { InputManager } from '../src/game/input';
import {
  HERO_ORDER, MENU_LAYOUT, MENU_PARENT, MENU_TITLES, type MenuData, type MenuItem, type MenuPage, PAUSE_LAYOUT, PAUSE_MENU_ITEMS, type Rect,
  TEST_LEVELS, CONFIRM_WAIT, TAP_SETTLE, chooseItem, chosenIndex, confirmed, createMenuState, menuHit, menuItems, moveChoice, openPage, pauseItemAt, requestTestLevel, tapAllowed, valueRect,
} from '../src/game/menuPages';
import { STAGES } from '../src/game/stages';
import { smallTextWidth, wrapSmall } from '../src/gfx/menuPagesArt';
import { menuData } from './kit';

const PAGES = Object.keys(MENU_TITLES) as MenuPage[];
const SAVE = { stageId: 'foundry2', score: 1234560, lives: 12 } as const;
/** Le situazioni che cambiano le voci o allungano le scritte. */
const CASES: Record<string, MenuData> = {
  'prima volta': menuData(),
  'a metà campagna': menuData(
    {
      save: SAVE, hasCustomLevel: true, bestBossRushFrames: 60 * 754, startAtBoss: true, superTest: true,
      records: Object.fromEntries(STAGES.map((s, i) => [s.id, { bestScore: 1234560, bestTimeFrames: 60 * 599, ...(i % 2 ? { legacy: true as const } : {}) }])),
    },
    { heroChoice: 'knuckles', musicVolume: 1, sfxVolume: 0, aspect43: true, emeralds: 7 }
  ),
};
const each = (run: (page: MenuPage, items: MenuItem[], where: string) => void): void => {
  for (const [name, data] of Object.entries(CASES)) for (const page of PAGES) run(page, menuItems(page, data), `${page}, ${name}`);
};
const centre = (r: Rect): [number, number] => [r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2)];

describe('Pagine del menu', () => {
  it('ogni voce sta nello schermo, è abbastanza alta per un dito e non copre le altre', () => {
    each((_page, items, where) => {
      expect(new Set(items.map((i) => i.id)).size, where).toBe(items.length);
      items.forEach(({ rect: a, id }, i) => {
        expect(a.x >= 0 && a.x + a.w <= SCREEN_WIDTH && a.y >= 0 && a.y + a.h <= MENU_LAYOUT.footerY, `${where}: ${id}`).toBe(true);
        expect(a.h, `${where}: ${id}`).toBeGreaterThanOrEqual(18);
        for (const { rect: b, id: other } of items.slice(i + 1)) {
          expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, `${where}: ${id} e ${other}`).toBe(false);
        }
      });
    });
  });

  it('dal menu principale si arriva a tutto, e INDIETRO riporta sempre alla pagina sopra', () => {
    const seen = new Set<string>();
    const pages: MenuPage[] = ['home'];
    for (const page of pages) {
      for (const item of menuItems(page, CASES['a metà campagna'])) {
        seen.add(item.id);
        if (item.kind === 'go' && PAGES.includes(item.id as MenuPage) && !pages.includes(item.id as MenuPage)) {
          expect(MENU_PARENT[item.id as MenuPage], item.id).toBe(page);
          pages.push(item.id as MenuPage);
        }
      }
    }
    expect([...pages].sort()).toEqual([...PAGES].sort());
    for (const id of [
      ...STAGES.map((s) => s.id), ...TEST_LEVELS.map((t) => t.id), 'continue', 'new', 'bossRush', 'special', 'bonus', 'create', 'play', 'controls', 'soundCheck',
      'hero', 'start', 'super', 'music', 'sfx', 'ghost', 'crt', 'aspect', 'reduceFlash', 'debug', 'dropDash', 'peelOut', 'coyote', 'jumpBuffer',
    ]) expect(seen.has(id), id).toBe(true);
  });

  it('un livello di prova è a tre tocchi dal titolo del menu, e sono gli stessi dell editor', () => {
    expect(menuItems('home', menuData()).some((i) => i.id === 'levels')).toBe(true);
    expect(menuItems('levels', menuData()).some((i) => i.id === 'tests')).toBe(true);
    expect(menuItems('tests', menuData())[0].id).toBe('demo:coast-blocks');
    expect(TEST_LEVELS.map((t) => t.id).sort()).toEqual(DEMO_LEVELS.map((d) => d.id).sort());
  });

  it('Invio apre la prima prova anche senza frecce e un cambio di voce o pagina annulla la richiesta', () => {
    const state = createMenuState();
    const items = menuItems('tests', menuData());
    openPage(state, 'tests', 0);
    const enter = () => requestTestLevel(state, items[chosenIndex(state, items)]);
    enter();
    expect(state.chosen.tests).toBe(items[0].id);
    expect(state.pendingTest).toBe(items[0].id);
    moveChoice(state, items, 'down');
    moveChoice(state, items, 'up');
    expect(state.pendingTest).toBeUndefined();
    enter();
    moveChoice(state, items, 'down');
    enter();
    expect(state.pendingTest).toBe(items[1].id);
    openPage(state, 'levels', 1);
    openPage(state, 'tests', 2);
    expect(state.chosen.tests).toBe(items[1].id);
    expect(state.pendingTest).toBeUndefined();
  });

  it('con le sole frecce si raggiunge ogni voce di ogni pagina', () => {
    each((page, items, where) => {
      const state = createMenuState();
      openPage(state, page, 0);
      const reached = new Set([items[chosenIndex(state, items)].id]);
      const queue = [...reached];
      for (const id of queue) {
        for (const dir of ['up', 'down', 'left', 'right'] as const) {
          state.chosen[page] = id;
          moveChoice(state, items, dir);
          const next = items[chosenIndex(state, items)].id;
          if (!reached.has(next)) queue.push(next);
          reached.add(next);
        }
      }
      expect(reached.size, where).toBe(items.length);
    });
  });

  it('nella griglia degli Act giù e su cambiano fila, destra e sinistra cambiano Act', () => {
    const items = menuItems('levels', menuData());
    const state = createMenuState();
    openPage(state, 'levels', 0);
    const go = (...dirs: Array<'up' | 'down' | 'left' | 'right'>): string => {
      for (const d of dirs) moveChoice(state, items, d);
      return items[chosenIndex(state, items)].id;
    };
    expect(go('right')).toBe('act2');
    expect(go('down')).toBe('jungle2');
    expect(go('down')).toBe('tests');
    expect(go('up')).toBe('jungle');
    expect(go('up')).toBe('act1');
    expect(go('left')).toBe('fortress2');
  });

  it('un tocco trova la voce giusta; sui valori la metà toccata dice da che parte girare', () => {
    each((_page, items, where) => {
      for (const item of items) {
        const hit = menuHit(items, ...centre(item.rect));
        expect(hit?.item.id, where).toBe(item.id);
        if (item.kind !== 'choice' && item.kind !== 'bar') continue;
        const v = valueRect(item);
        const y = v.y + v.h / 2;
        expect(menuHit(items, v.x + 4, y)!.dir, item.id).toBe(-1);
        expect(menuHit(items, v.x + v.w - 4, y)!.dir, item.id).toBe(1);
        // Il volume si regola solo toccando la barra; le altre voci girano anche toccando il nome
        if (item.label) expect(menuHit(items, item.rect.x + 4, y)!.dir, item.id).toBe(item.kind === 'bar' ? 0 : 1);
      }
    });
    expect(menuHit(menuItems('home', menuData()), 400, 230)).toBeNull();
  });

  it('CONTINUA c è solo con una partita da riprendere, ed è la prima voce', () => {
    const ids = (data: MenuData): string[] => menuItems('adventure', data).map((i) => i.id);
    expect(ids(menuData())).toEqual(['new', 'hero', 'back']);
    expect(ids(menuData({ save: { ...SAVE, stageId: 'act1' } }))).toEqual(['new', 'hero', 'back']);
    expect(ids(menuData({ save: SAVE }))).toEqual(['continue', 'new', 'hero', 'back']);
  });

  it('la conferma chiesta e gli avvisi cadono appena si sceglie altro', () => {
    const items = menuItems('adventure', menuData({ save: SAVE }));
    const state = createMenuState();
    openPage(state, 'adventure', 0);
    chooseItem(state, items[1]);
    state.confirming = 'new';
    state.notice = 'avviso';
    chooseItem(state, items[1]);
    expect(state).toMatchObject({ confirming: 'new', notice: null });
    moveChoice(state, items, 'down');
    expect(state.confirming).toBeNull();
    state.confirming = 'new';
    openPage(state, 'home', 0);
    expect(state.confirming).toBeNull();
  });

  it('un doppio tocco non cancella la partita salvata e non sceglie nella pagina appena aperta', () => {
    const state = createMenuState();
    openPage(state, 'adventure', 100);
    expect(tapAllowed(state, 100 + TAP_SETTLE - 1)).toBe(false);
    expect(tapAllowed(state, 100 + TAP_SETTLE)).toBe(true);
    expect(confirmed(state, 'new', 200)).toBe(false);
    expect(confirmed(state, 'new', 200 + CONFIRM_WAIT - 1)).toBe(false);
    expect(confirmed(state, 'new', 200 + CONFIRM_WAIT)).toBe(true);
    // Scegliendo altro in mezzo si ricomincia a chiedere
    chooseItem(state, menuItems('adventure', menuData({ save: SAVE }))[2]);
    expect(confirmed(state, 'new', 400)).toBe(false);
  });

  it('ogni pagina ricorda la voce scelta, tranne INDIETRO', () => {
    const state = createMenuState();
    openPage(state, 'challenges', 0);
    const items = menuItems('challenges', menuData());
    chooseItem(state, items[1]);
    openPage(state, 'home', 0);
    openPage(state, 'challenges', 0);
    expect(items[chosenIndex(state, items)].id).toBe('special');
    chooseItem(state, items.at(-1)!);
    openPage(state, 'home', 0);
    openPage(state, 'challenges', 0);
    expect(chosenIndex(state, items)).toBe(0);
  });
});

describe('Scritte del menu', () => {
  /** I segni che il font piccolo sa scrivere (le lettere accentate diventano semplici). */
  const drawable = /^[A-Z0-9 *.,:!\-+_<>%&()/?'ÀÈÉÌÒÙ]*$/;

  it('stanno al loro posto e usano solo segni del font', () => {
    const heroes = HERO_ORDER.map((heroChoice) => menuData({}, { heroChoice }));
    for (const data of [...Object.values(CASES), ...heroes]) {
      for (const page of PAGES) {
        for (const item of menuItems(page, data)) {
          const where = `${page}: ${item.id}`;
          for (const t of [item.label, item.sub ?? '', item.value ?? '', item.note]) expect(t.toUpperCase(), where).toMatch(drawable);
          if (page === 'levels') expect(smallTextWidth(item.note), where).toBeLessThanOrEqual(SCREEN_WIDTH - 8);
          else expect(wrapSmall(item.note, MENU_LAYOUT.panel.w - 14).length, where).toBeLessThanOrEqual(8);
          if (item.kind === 'act') expect(smallTextWidth(item.sub!), where).toBeLessThanOrEqual(item.rect.w - 4);
          else if (item.kind === 'choice') {
            const v = valueRect(item);
            expect(smallTextWidth(item.value!), where).toBeLessThanOrEqual(v.w - 28);
            const labelX = item.rect.h < 24 ? 7 : 30;
            if (item.label) expect(labelX + smallTextWidth(item.label), where).toBeLessThanOrEqual(v.x - item.rect.x);
          } else if (item.kind === 'go') {
            expect(30 + Math.max(smallTextWidth(item.label), smallTextWidth(item.sub ?? '')), where).toBeLessThanOrEqual(item.rect.w - 18);
          }
        }
      }
    }
  });

  it('una parola troppo lunga non ferma l andare a capo', () => {
    expect(wrapSmall('UNO DUE TRE', 46)).toEqual(['UNO DUE', 'TRE']);
    expect(wrapSmall('PRECIPITEVOLISSIMEVOLMENTE SI', 45)).toEqual(['PRECIPITEVOLISSIMEVOLMENTE', 'SI']);
    expect(wrapSmall('', 45)).toEqual([]);
  });
});

describe('Pausa e tasti', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ogni voce della pausa si sceglie col dito', () => {
    PAUSE_MENU_ITEMS.forEach((_, i) => expect(pauseItemAt(SCREEN_WIDTH / 2, PAUSE_LAYOUT.y + (i + 0.5) * PAUSE_LAYOUT.step)).toBe(i));
    expect(pauseItemAt(SCREEN_WIDTH / 2, PAUSE_LAYOUT.y - 2)).toBe(-1);
    expect(pauseItemAt(PAUSE_LAYOUT.x - 2, PAUSE_LAYOUT.y + 5)).toBe(-1);
    expect(pauseItemAt(SCREEN_WIDTH / 2, PAUSE_LAYOUT.y + PAUSE_MENU_ITEMS.length * PAUSE_LAYOUT.step + 1)).toBe(-1);
  });

  it('nei menu Start del gamepad conferma e B torna indietro', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    vi.stubGlobal('window', { addEventListener: () => {} });
    vi.stubGlobal('navigator', { getGamepads: () => [{ axes: [0, 0], buttons }] });
    const input = new InputManager();
    const press = (i: number): ReturnType<InputManager['poll']> => {
      buttons[i].pressed = true;
      const now = input.poll();
      buttons[i].pressed = false;
      input.poll();
      return now;
    };
    input.poll();
    expect(press(9)).toMatchObject({ startPressed: true, pausePressed: true, backPressed: false });
    expect(press(1)).toMatchObject({ backPressed: true, jumpPressed: true, pausePressed: false });
    expect(press(0)).toMatchObject({ startPressed: true, backPressed: false });
  });
});
