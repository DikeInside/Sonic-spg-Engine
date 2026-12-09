/**
 * Qualcosa che si carica alla prima richiesta (per esempio l'editor, con un import dinamico).
 *
 * - Più richieste mentre si scarica fanno un solo caricamento.
 * - Risponde solo l'ultima richiesta, e solo se è ancora voluta (`stillWanted`): se nel frattempo si è usciti
 *   dalla schermata, o è arrivata un'altra richiesta, quella vecchia non apre niente.
 * - Se il caricamento fallisce, la richiesta successiva richiama `load`. Alcuni browser però ricordano l'errore di
 *   un import() finché la pagina resta aperta: lì il nuovo tentativo fallisce subito e serve ricaricare la pagina.
 */
export class LazyLoader<T> {
  private value: T | null = null;
  private pending: Promise<T> | null = null;
  private latest = 0;

  constructor(private readonly load: () => Promise<T>) {}

  /** Il valore, se è già caricato. */
  get ready(): T | null {
    return this.value;
  }

  /** Chiede il valore: `onReady` subito se è già caricato, altrimenti a caricamento finito; `onError` se fallisce. */
  request(onReady: (value: T) => void, onError: (err: unknown) => void, stillWanted: () => boolean = () => true): void {
    const id = ++this.latest;
    if (this.value !== null) {
      onReady(this.value);
      return;
    }
    if (!this.pending) {
      const pending = this.load().then((value) => {
        this.value = value;
        return value;
      });
      this.pending = pending;
      pending.catch(() => {
        if (this.pending === pending) this.pending = null;
      });
    }
    this.pending.then(
      (value) => {
        if (id === this.latest && stillWanted()) onReady(value);
      },
      (err: unknown) => {
        if (id === this.latest && stillWanted()) onError(err);
      },
    );
  }
}
