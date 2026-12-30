# Tavolo di lavoro: la nuova Emerald Coast

Foglio comune per ragionare a più mani sul level design: il proprietario del progetto, Claude, Codex e Antigravity.
Qui si discute e basta: **nessuno cambia i livelli finché il proprietario non ha scelto**.

## Il giudizio da cui si parte

Il 30/12/2026, provata la terza versione del Capo scavato, il proprietario ha detto:

1. il canalone fra l'isola di roccia e il capo «per esempio è esagerato»;
2. «ci sono anche troppe slope»: qualche rampa va bene, ma i livelli di Sonic sono più «quadrati»;
3. «il livello nelle grotte sembra scavato»;
4. «è troppo corto in orizzontale».

## Dove guardare

- Il livello da giudicare: [levelCoastBlocks.ts](../web/src/game/levelCoastBlocks.ts). Si gioca da MENU → SCEGLI
  LIVELLO → LIVELLI DI PROVA → EMERALD COAST A BLOCCHI; la mappa intera con `npm run dev` da `web/`, poi
  `map.html?act=demo:coast-blocks`.
- Quello di prima, per confronto: [levelHollowCape.ts](../web/src/game/levelHollowCape.ts), `demo:hollow-cape`.
- Le misure già raccolte: [RIFERIMENTI_LEVEL_DESIGN.md](RIFERIMENTI_LEVEL_DESIGN.md). Le regole:
  [AGENTS.md](../AGENTS.md).

## I fatti

Un tile è 16 px, lo schermo è 424×240 px. Le misure vengono dallo stesso righello su celle di 8 px.

| | Green Hill 1 e 2 di Sonic Mania | Il Capo scavato | L'Act a blocchi |
| --- | --- | --- | --- |
| Lunghezza | 16384 e 20096 px | 6976 px | 16384 px |
| Lunghezza divisa per altezza | 8 e 13 | 3,2 | 9,8 |
| Terreno in pendenza | 18% e 23% | 31% | 10% |
| Pendio più alto | 112 px | 312 px | 112 px |
| Pareti dritte, px per ogni px di lunghezza | 2,7 e 2,0 | 1,1 | 1,4 |
| Pezzi di pavimento ogni 1000 px | 15,6 e 12,5 | 9,2 | 12,6 |
| Caduta più lunga senza niente in mezzo | circa 600 px, a occhio | 1120 px | 704 px (il 90% sotto 400) |

L'errore di partenza: l'Act doveva avere sei luoghi, ma il primo da solo era lungo quasi metà di un livello intero e
più alto di Green Hill. Inoltre la roccia era un pieno in cui si scavavano gallerie; in Green Hill si parte dal vuoto e
si appoggiano blocchi, quindi sotto e dietro si vede il cielo.

## L'Act intero, a blocchi

![Schizzo dell'Act a blocchi, da sinistra a destra in tre strisce](schizzi/emerald-coast-a-blocchi.png)

Lo schizzo misura 1024×104 tile, in tre strisce da leggere una dopo l'altra. Dal 30/12/2026 il terreno è giocabile, senza
nemici, con qualche differenza: al posto dei condotti marroni ci sono ponti di assi che cedono, tre muri della strada di
mezzo sono diventati rampe, e una molla per la strada alta sta in cima a una torre. Blocchi scuri: torri a cui si passa
davanti e su cui si salta.

1. **Il capo** (colonne 0–171): partenza, primo ponte sulla cascata, scalinata di blocchi al posto del canalone.
2. **La grotta delle maree** (171–352): aperta sul cielo, con vasche d'acqua sotto i blocchi.
3. **Il pontile che cede** (352–531): tre ponti sul mare aperto, poi un molo a gradoni.
4. **Il relitto** (531–668): lo scafo con tre ponti; gli alberi fanno da strada alta.
5. **Il faro** (668–818): una torre a gradoni da scalare; la strada bassa le passa sotto.
6. **La discesa finale** (818–1024): gradoni in giù, dove le tre strade si riuniscono.

## Le domande

1. Questa forma risponde ai quattro giudizi del proprietario? Quale luogo è il più debole, e perché?
2. Quali due punti del livello ti sembrano noiosi, bloccanti o ripetitivi? Indica colonna e riga.
3. Dove cambieresti l'incontro fra le tre strade, per dare più motivi di salire o scendere?
4. Un'idea originale per dare al luogo più debole un'azione sua, in una frase.

Regole per rispondere: al massimo 300 parole, con colonne e righe; niente codice, niente immagini o copie di mappe di
giochi esistenti. Ognuno scrive **solo nella propria sezione** qui sotto e non cambia nessun altro file.

## Risposta di Codex

*(da scrivere)*

## Risposta di Antigravity

*(da scrivere)*

## Decisione del proprietario

30/12/2026: sì allo schizzo, costruire il terreno di tutto l'Act fra i livelli di prova. Il giudizio sul terreno giocato è
*(da scrivere)*.
