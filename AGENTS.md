# Guida per chi lavora al progetto (persone e agenti AI)

## Da dove partire
- **Cosa è stato fatto e cosa si sta facendo**: [ROADMAP.md](ROADMAP.md). La milestone «In corso» ha l'elenco
  dei prossimi passi, nell'ordine deciso, e i principi di level design.
- **Come funziona il gioco e dove sono i file**: [README.md](README.md), sezione «Struttura del Repository».
- **Nemici e gimmick come plugin**: [docs/PLUGINS.md](docs/PLUGINS.md). **Formato dei livelli**:
  [docs/SONIC_LEVEL_JSON.md](docs/SONIC_LEVEL_JSON.md).
- Prima di iniziare: `git log --oneline -15` e la milestone in corso. A fine lavoro: aggiornare la ROADMAP
  (spuntare il punto, citare il commit, scrivere cosa resta aperto).

## Comandi (dalla cartella `web/`)
| | |
| --- | --- |
| `npm ci` | installa le dipendenze |
| `npm run dev` | gioco su http://localhost:5173 |
| `npx tsc --noEmit -p .` | controllo dei tipi |
| `npm test` | tutta la suite Vitest |
| `npm run build` | build di produzione in `web/dist` |

Node: la versione è in [.nvmrc](.nvmrc) (Node 26 LTS), la stessa della CI. La CI di GitHub Pages esegue test e
build a ogni push su `main`: un test che fallisce blocca la pubblicazione del sito.

## Regole
- **Un commit per punto**, messaggio in inglese come quelli già nel repository (`feat(…)`, `fix(…)`, `docs:`,
  `refactor:`, `perf(…)`). Il push lo decide il proprietario del progetto.
- **Ogni punto**: test nuovi, poi `tsc`, `npm test`, `npm run build` e una prova nel browser. Per i lavori grandi,
  una revisione indipendente (un secondo agente che prova il lavoro e lo rimanda indietro se non basta).
- **Solo design originali**: nemici, gimmick, livelli, grafica e musica nuovi non copiano giochi esistenti. Ci si
  ispira ai principi (vedi la ROADMAP), non ai disegni.
- **Campagna**: i livelli si possono cambiare per i punti della milestone in corso; ogni Act cambiato va riprovato
  con i test di attraversamento (`web/tests/zones.test.ts`, `web/tests/stages.test.ts`) e giocato nel browser.
- **Determinismo**: niente numeri casuali non ripetibili nel motore e in `step` dei plugin; usare il tick o un seme.
- **Pixel art generata in codice** (`web/src/gfx/*Art.ts`): pixel interi, poche tinte per oggetto.
- **Documentazione**: in italiano. Un file nuovo va aggiunto all'albero del README e ogni file di test all'elenco
  dei test: `web/tests/docs.test.ts` lo controlla, insieme ai link dei Markdown.
- Non committare `.claude/` né file locali o generati (`web/dist`).
