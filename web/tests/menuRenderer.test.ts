import { describe, expect, it } from 'vitest';
import { MenuRenderer, type MenuWorld } from '../src/gfx/menuRenderer';
import type { SpriteAtlas } from '../src/gfx/pixelAtlas';
import { PixelRenderer } from '../src/gfx/renderer';
import { MENU_TITLES, type MenuPage, menuItems } from '../src/game/menuPages';
import { menuData } from './kit';

const DATA = menuData();

/** Un oggetto che accetta qualunque chiamata e qualunque valore: basta per disegnare senza una tela vera. */
function sink(): never {
  const store: Record<PropertyKey, unknown> = {};
  const fn = (): unknown => proxy;
  const proxy: unknown = new Proxy(fn, {
    get: (_t, k) => (k in store ? store[k] : k === 'measureText' ? () => ({ width: 0 }) : k === Symbol.toPrimitive ? () => 0 : fn),
    set: (_t, k, v) => {
      store[k] = v;
      return true;
    },
  });
  return proxy as never;
}

const SCREENS = ['renderTitleScreen', 'renderMenu', 'renderControls', 'renderSoundCheck', 'renderEndingScreen'];

describe('Menu separati dal mondo (Milestone 8, punto 13)', () => {
  it('le schermate dei menu stanno nel MenuRenderer, non nel renderer del mondo', () => {
    for (const m of SCREENS) {
      expect(typeof (MenuRenderer.prototype as unknown as Record<string, unknown>)[m], m).toBe('function');
      expect((PixelRenderer.prototype as unknown as Record<string, unknown>)[m], m).toBeUndefined();
    }
    const renderer = new PixelRenderer(sink() as SpriteAtlas);
    expect(renderer.menus).toBeInstanceOf(MenuRenderer);
  });

  it('dal mondo usano solo sfondo, testo grande e dissolvenza', () => {
    const calls: string[] = [];
    const world: MenuWorld = {
      renderParallaxBackground: () => void calls.push('parallax'),
      drawGenesisLargeText: () => void calls.push('text'),
      renderFadeOverlay: () => void calls.push('fade'),
    };
    const menus = new MenuRenderer(sink() as SpriteAtlas, world);
    for (let tick = 0; tick < 400; tick += 37) {
      menus.renderTitleScreen(sink(), tick, tick, 'sonic_tails');
      menus.renderEndingScreen(sink(), tick, 'sonic', 12345, tick % 8);
      for (const page of Object.keys(MENU_TITLES) as MenuPage[]) {
        const items = menuItems(page, DATA);
        for (let chosen = 0; chosen < items.length; chosen++) {
          menus.renderMenu(sink(), tick, { page, items, chosen, data: DATA, touch: tick % 2 === 0, notice: null });
        }
      }
    }
    expect(calls.length).toBeGreaterThan(0);
    expect(new Set(calls).size).toBeLessThanOrEqual(3);
  });
});
