import { describe, expect, it } from 'vitest';
import { LazyLoader } from '../src/game/lazyLoad';

// Il caricamento dell'editor alla prima apertura (main.ts usa LazyLoader per import('./game/editor')).

/** Un caricamento che si conclude a comando, per provare le richieste che arrivano nel frattempo. */
function controlled<T>() {
  const calls: { resolve: (v: T) => void; reject: (e: unknown) => void }[] = [];
  const load = () => new Promise<T>((resolve, reject) => calls.push({ resolve, reject }));
  return { load, calls };
}
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('LazyLoader (editor caricato alla prima apertura)', () => {
  it('due aperture mentre si scarica fanno un solo caricamento, e apre solo l\'ultima', async () => {
    const { load, calls } = controlled<string>();
    const loader = new LazyLoader(load);
    const opened: string[] = [];
    loader.request((v) => opened.push(`prima ${v}`), () => opened.push('errore'));
    loader.request((v) => opened.push(`seconda ${v}`), () => opened.push('errore'));
    expect(calls.length).toBe(1);
    calls[0].resolve('editor');
    await flush();
    expect(opened).toEqual(['seconda editor']);
    expect(loader.ready).toBe('editor');
  });

  it('se si è usciti durante il caricamento, l\'editor non si apre', async () => {
    const { load, calls } = controlled<string>();
    const loader = new LazyLoader(load);
    let screen = 'editor';
    const opened: string[] = [];
    loader.request((v) => opened.push(v), () => opened.push('errore'), () => screen === 'editor');
    screen = 'select';
    calls[0].resolve('editor');
    await flush();
    expect(opened).toEqual([]);
    // È comunque pronto per la volta dopo, senza un altro caricamento
    loader.request((v) => opened.push(v), () => opened.push('errore'));
    expect(opened).toEqual(['editor']);
    expect(calls.length).toBe(1);
  });

  it('una volta caricato si apre subito, senza aspettare', () => {
    const loader = new LazyLoader(() => Promise.resolve('editor'));
    return new Promise<void>((done) => {
      loader.request(() => {
        let now = false;
        loader.request(() => (now = true), () => undefined);
        expect(now).toBe(true);
        done();
      }, () => undefined);
    });
  });

  it('se il caricamento fallisce lo dice all\'ultima richiesta, e la volta dopo riprova', async () => {
    const { load, calls } = controlled<string>();
    const loader = new LazyLoader(load);
    const seen: string[] = [];
    loader.request((v) => seen.push(v), (e) => seen.push(`errore ${String(e)}`));
    calls[0].reject('senza rete');
    await flush();
    expect(seen).toEqual(['errore senza rete']);
    expect(loader.ready).toBeNull();
    loader.request((v) => seen.push(v), (e) => seen.push(`errore ${String(e)}`));
    expect(calls.length).toBe(2);
    calls[1].resolve('editor');
    await flush();
    expect(seen).toEqual(['errore senza rete', 'editor']);
  });

  it('un errore arrivato dopo l\'uscita non si mostra', async () => {
    const { load, calls } = controlled<string>();
    const loader = new LazyLoader(load);
    let wanted = true;
    const seen: string[] = [];
    loader.request((v) => seen.push(v), () => seen.push('errore'), () => wanted);
    wanted = false;
    calls[0].reject('senza rete');
    await flush();
    expect(seen).toEqual([]);
  });
});
