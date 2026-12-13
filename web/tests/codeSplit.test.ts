/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { chunkFor } from '../src/build/chunks';
import * as objects from '../src/game/objects';
import * as objectTypes from '../src/game/objectTypes';

// Riordino del codice (punto 8): il gioco parte senza l'editor, il motore sta in un file a parte,
// e i tipi degli oggetti spostati in objectTypes.ts si importano ancora da objects.ts.

const SOURCES = import.meta.glob(['../src/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Il modulo indicato da un import relativo, senza estensione (le chiavi di SOURCES sono come '../src/game/x.ts'). */
function resolve(from: string, spec: string): string {
  const parts = from.split('/').slice(0, -1);
  for (const p of spec.split('/')) {
    if (p === '.') continue;
    if (p === '..') parts.pop();
    else parts.push(p);
  }
  return parts.join('/');
}

/** Gli import e i re-export di un file (apici singoli o doppi): modulo e se è solo di tipi (sparisce nel build). */
function importsOf(file: string, src = SOURCES[file]): { module: string; typeOnly: boolean }[] {
  const out: { module: string; typeOnly: boolean }[] = [];
  const re = /^\s*(import|export)\s+(type\s+)?([^;'"]*?\s+from\s+)?(['"])([^'"]+)\4/gm;
  for (const m of src.matchAll(re)) {
    if (m[1] === 'export' && !m[3]) continue;
    if (m[5].startsWith('.')) out.push({ module: resolve(file, m[5]), typeOnly: !!m[2] });
  }
  return out;
}

const fileOf = (module: string) => [`${module}.ts`, `${module}/index.ts`].find((f) => f in SOURCES);

describe('Riordino del codice', () => {
  it('trova gli import anche quando vanno a capo, e riconosce quelli solo di tipi', () => {
    const main = importsOf('../src/main.ts');
    expect(main.length).toBeGreaterThan(10);
    expect(main).toContainEqual({ module: '../src/game/editor', typeOnly: true });
    expect(importsOf('../src/game/objects.ts')).toContainEqual({ module: '../src/game/objectTypes', typeOnly: false });
    // Anche con le virgolette doppie, su più righe e senza `from`
    const src = 'import {\n  a,\n  b,\n} from "./game/editor";\nimport type { C } from "./x";\nimport "./side";\nexport { d };\n';
    expect(importsOf('../src/fake.ts', src)).toEqual([
      { module: '../src/game/editor', typeOnly: false },
      { module: '../src/x', typeOnly: true },
      { module: '../src/side', typeOnly: false },
    ]);
  });

  it('il gioco parte senza l\'editor: nessun import statico da main.ts ci arriva, nemmeno passando per altri file', () => {
    const seen = new Set<string>();
    const path = new Map<string, string>();
    const todo = ['../src/main'];
    while (todo.length > 0) {
      const module = todo.pop()!;
      if (seen.has(module)) continue;
      seen.add(module);
      const file = fileOf(module);
      if (!file) continue;
      for (const imp of importsOf(file)) {
        if (imp.typeOnly || seen.has(imp.module)) continue;
        if (!path.has(imp.module)) path.set(imp.module, module);
        todo.push(imp.module);
      }
    }
    const chain = (m: string): string => (path.has(m) ? `${chain(path.get(m)!)} → ${m}` : m);
    expect(seen.has('../src/game/editor'), chain('../src/game/editor')).toBe(false);
    // E main.ts lo carica davvero quando serve
    expect(SOURCES['../src/main.ts']).toContain("import('./game/editor')");
  });

  it('il motore non importa niente dal resto del gioco (così il suo file a parte resta valido)', () => {
    const engine = Object.keys(SOURCES).filter((f) => f.startsWith('../src/engine/'));
    expect(engine.length).toBeGreaterThan(5);
    for (const file of engine) {
      for (const imp of importsOf(file)) expect(imp.module.startsWith('../src/engine/'), `${file} importa ${imp.module}`).toBe(true);
    }
  });

  it('nel build i file del motore finiscono nel file «engine», tutto il resto no (anche con i percorsi di Windows)', () => {
    expect(chunkFor('/home/me/web/src/engine/player.ts')).toBe('engine');
    expect(chunkFor('C:\\Users\\me\\web\\src\\engine\\terrain.ts')).toBe('engine');
    expect(chunkFor('/home/me/web/src/game/levels/act1.json')).toBe('campaign');
    expect(chunkFor('C:\\Users\\me\\web\\src\\game\\levels\\ruins2.json')).toBe('campaign');
    expect(chunkFor('/home/me/web/src/game/editor.ts')).toBeUndefined();
    expect(chunkFor('/home/me/web/src/gfx/renderer.ts')).toBeUndefined();
    expect(chunkFor('/home/me/web/node_modules/engine/index.js')).toBeUndefined();
  });

  it('i tipi e le costanti spostati in objectTypes.ts si importano ancora da objects.ts', () => {
    const moved = Object.keys(objectTypes);
    expect(moved.length).toBeGreaterThan(0);
    for (const name of moved) {
      expect((objects as Record<string, unknown>)[name], name).toBe((objectTypes as Record<string, unknown>)[name]);
    }
    expect(SOURCES['../src/game/objects.ts']).toContain("export * from './objectTypes';");
  });
});
