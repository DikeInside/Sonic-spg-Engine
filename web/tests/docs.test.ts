/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

// La documentazione non deve puntare a file che non ci sono più: link dei Markdown e file della struttura del README.

const DOCS = import.meta.glob(['../../*.md', '../../docs/*.md'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const FILES = Object.keys(
  import.meta.glob([
    '../../*.md',
    '../../Makefile',
    '../../LICENSE',
    '../../.nvmrc',
    '../../docs/**/*',
    '../../scripts/*',
    '../../.github/**/*',
    '../../assets/*.webmanifest',
    '../../web/*.{html,json,ts}',
    '../../web/src/**/*',
    '../../web/tests/*',
    '../../web/scripts/*',
  ]),
);

/** Un percorso relativo a una cartella del repository, normalizzato ('a/b/../c' → 'a/c'). */
function join(dir: string, rel: string): string {
  const parts = dir.split('/').filter(Boolean);
  for (const p of rel.split('/')) {
    if (p === '' || p === '.') continue;
    if (p === '..') parts.pop();
    else parts.push(p);
  }
  return parts.join('/');
}

// Le chiavi di import.meta.glob sono relative a web/tests
const repoPath = (key: string) => join('web/tests', key);
// import.meta.glob non restituisce il file che lo chiama: questo test esiste per forza
const EXISTING = new Set([...FILES.map(repoPath), 'web/tests/docs.test.ts']);
const docs = Object.entries(DOCS).map(([key, text]) => ({ path: repoPath(key), text }));

const FILE_RE = /^[\w.-]+\.(?:ts|mjs|py|md|yml|sh|html)$/;

/**
 * I percorsi completi dei file di un albero disegnato con ├── └── │: la cartella di ogni riga viene dalla sua
 * rientranza (4 caratteri per livello). Una voce può elencare più nomi separati da « / » o « & ».
 */
function treeFiles(block: string): string[] {
  const dirs: string[] = [];
  const out: string[] = [];
  for (const line of block.split('\n')) {
    const at = line.search(/[├└]── /);
    if (at < 0) continue;
    const depth = at / 4;
    const entry = line.slice(at + 4).split(/\s+#/)[0].trim();
    dirs.length = depth;
    for (const name of entry.split(/ [/&] /).map((n) => n.trim())) {
      if (name.endsWith('/')) dirs[depth] = name.slice(0, -1);
      else if (FILE_RE.test(name)) out.push([...dirs.slice(0, depth), name].join('/'));
    }
  }
  return out;
}

describe('Documentazione', () => {
  it('trova README, ROADMAP e le guide in docs/', () => {
    const paths = docs.map((d) => d.path);
    for (const p of ['README.md', 'ROADMAP.md', 'docs/PLUGINS.md', 'docs/SONIC_LEVEL_JSON.md', 'docs/DEPLOY_VPS.md', 'docs/RIFERIMENTI_LEVEL_DESIGN.md']) expect(paths).toContain(p);
    expect(EXISTING.has('web/src/main.ts')).toBe(true);
    expect(EXISTING.has('.github/workflows/deploy-pages.yml')).toBe(true);
  });

  it('ogni link a un file del repository nei Markdown punta a un file che esiste', () => {
    const broken: string[] = [];
    for (const { path, text } of docs) {
      const dir = path.split('/').slice(0, -1).join('/');
      for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = m[1].split('#')[0];
        if (target === '' || /^[a-z]+:/i.test(target)) continue;
        if (!EXISTING.has(join(dir, target))) broken.push(`${path}: ${m[1]}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('legge le cartelle dell\'albero dalla rientranza', () => {
    const tree = [
      '.',
      '├── web/                # motore',
      '│   ├── index.html',
      '│   ├── src/',
      '│   │   ├── a.ts / b.ts # due file',
      '│   │   └── gfx/',
      '│   │       └── c.ts',
      '│   └── d.ts',
      '├── .github/workflows/',
      '│   └── e.yml',
      '└── raw/ tiles/ & Makefile',
    ].join('\n');
    expect(treeFiles(tree)).toEqual(['web/index.html', 'web/src/a.ts', 'web/src/b.ts', 'web/src/gfx/c.ts', 'web/d.ts', '.github/workflows/e.yml']);
  });

  it('ogni file della struttura del repository del README esiste, nella cartella indicata', () => {
    const readme = docs.find((d) => d.path === 'README.md')!.text;
    const block = readme.split('## Struttura del Repository')[1].split('```')[1];
    const files = treeFiles(block);
    expect(files.length).toBeGreaterThan(80);
    expect(files.filter((f) => !EXISTING.has(f))).toEqual([]);
  });

  it('il README elenca tutti i file di test della suite', () => {
    const readme = docs.find((d) => d.path === 'README.md')!.text;
    const tests = [...EXISTING].filter((p) => /^web\/tests\/[^/]+\.test\.ts$/.test(p)).map((p) => p.split('/').pop()!);
    expect(tests.length).toBeGreaterThan(15);
    expect(tests.filter((t) => !readme.includes(t))).toEqual([]);
  });
});
