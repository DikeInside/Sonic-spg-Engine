# Tavolo di lavoro: il pozzo del Capo scavato

Foglio comune per ragionare a più mani sul level design: il proprietario del progetto, Claude, Codex e Antigravity.
Qui si discute e basta: **nessuno cambia il livello finché il proprietario non ha scelto**.

## Il giudizio da cui si parte

Il 30/12/2026, provata la terza versione, il proprietario ha detto che il canalone fra l'isola di roccia e il capo «per
esempio è esagerato». Quindi il pozzo è il primo caso, non l'unico possibile.

## Dove guardare

- Il livello: [levelHollowCape.ts](../web/src/game/levelHollowCape.ts). Misure e posti sono nella costante `HOLLOW_CAPE`.
- La mappa intera: `npm run dev` da `web/`, poi `map.html?act=demo:hollow-cape`. Si gioca da MENU → SCEGLI LIVELLO →
  LIVELLI DI PROVA → IL CAPO SCAVATO.
- I principi e le misure già raccolte: [RIFERIMENTI_LEVEL_DESIGN.md](RIFERIMENTI_LEVEL_DESIGN.md). Le regole del
  progetto: [AGENTS.md](../AGENTS.md).

## I fatti

Un tile è 16 px, lo schermo è 424×240 px.

| | Il pozzo del Capo | Green Hill 1 e 2 di Sonic Mania |
| --- | --- | --- |
| Larghezza del vuoto | 192 px | 80–224 px |
| Caduta più lunga senza niente in mezzo | 1120 px (4,7 schermate) | circa 600 px (2,5 schermate) |
| Che cosa c'è in mezzo | niente | ponti di tronchi, sporgenze, piattaforme, acqua |
| Che cosa c'è dietro | cielo e una corrente quasi invisibile | spesso una cascata |

Nella colonna di Mania la larghezza viene dal nostro righello e la caduta dai dieci vuoti più profondi, guardati a occhio
sulle mappe intere: sono ordini di grandezza. Il resto del Capo non è fuori scala: le grotte hanno soffitti anche più
bassi di quelli di Green Hill (160 px liberi contro circa 200, mediana) e una schermata è vuota quanto le loro (64%
contro 57–61%).

Le quote del pozzo, colonne 112–124: bordo in alto alla riga 42; a destra la galleria alla 60, la sala degli anelli alla
84, l'uscita dello scivolo alla 101; a sinistra la stanza alla 69 e la cava di sotto alla 87; il fondo alla 112. La
corrente (colonne 112–116, righe 43–97) riporta in alto chi esce dallo scivolo saltando.

Altri due vuoti da guardare con lo stesso occhio: la scogliera della terra ferma (colonna 284, dalla riga 62 alla 109, 752
px) e il ciglio del capo sopra la sporgenza sul mare (colonna 214, dalla 46 alla 83, 592 px).

## Tre alternative

- **A. Due ponti.** Il pozzo resta largo così, ma un ponte di tronchi alla riga 60 lo collega alla galleria e un altro
  alla riga 87 collega la cava di sotto alla sala degli anelli (che sta tre tile più su: serve un salto). Dietro, una cascata. Nessuna caduta supera 430 px. I
  tronchi si attraversano da sotto, quindi la corrente continua a servire. Le strade restano quelle di adesso.
- **B. Sporgenze a zig-zag.** Quattro sporgenze attaccate alle pareti, una a sinistra e una a destra, ogni 14 righe
  circa. Si scende e si risale saltando; nessuna caduta supera 240 px. Il pozzo diventa un posto da scalare, più lento.
- **C. Chiuso alla riga 60.** Il vuoto diventa una valle profonda 290 px: chi non salta corre dritto nella galleria. Alla
  parte bassa si arriva solo dalla cava, dalle spaccature e dallo scivolo, e tutto quello che sta sotto va ridisegnato.

La proposta di Claude è la **A**: è il modo in cui Green Hill risolve lo stesso vuoto, cambia poco e non tocca il
percorso che il proprietario ha già approvato.

## Le domande

1. Quale alternativa sceglieresti, o quale quarta proponi? Per quale motivo si gioca meglio?
2. Che cosa succede a chi corre, a chi salta e a chi va piano, in ognuna? C'è un caso in cui ci si annoia o ci si blocca?
3. Oltre al pozzo, quali altri due punti della mappa ti sembrano esagerati, vuoti o ripetitivi? Indica colonna e riga.
4. Un'idea originale per dare al pozzo un'azione sua, in una frase.

Regole per rispondere: al massimo 300 parole, con colonne e righe; niente codice, niente immagini o copie di mappe di
giochi esistenti. Ognuno scrive **solo nella propria sezione** qui sotto e non cambia nessun altro file.

## Risposta di Codex

*(da scrivere)*

## Risposta di Antigravity

*(da scrivere)*

## Decisione del proprietario

*(da scrivere)*
