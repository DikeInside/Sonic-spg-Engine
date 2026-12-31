# Revisione indipendente della campagna

**10 Act rimandati su 16 alla prima bozza. Tutti e 16 superano il riesame.** I tre voti su dieci misurano nell’ordine **originalità** (gesto caratteristico e sua evoluzione), **divertimento** (ritmo, scelte e recupero) e **ricchezza** (dislivelli, oggetti utili e dettagli del bioma). Basta un voto sotto **7,5/10** per chiedere un altro passaggio. Il divertimento resta una stima da verificare con giocatori.

![I sedici nuovi elementi dei biomi](screenshots/07_campaign_biomes.png)

## Grotta delle maree

Il giocatore ha trovato i livelli troppo simili a corridoi. Nella [#6](https://github.com/DikeInside/Sonic-spg-Engine/issues/6) la domanda è se un luogo inviti a fermarsi, tornare sui propri passi e scoprire un altro accesso. I voti qui sotto riguardano il solo tratto fra i primi due segnapunti di Emerald Coast 1. Le tabelle successive descrivono la campagna v3 prima della grotta.

| Prova del revisore in Chromium | Esplorazione | Divertimento | Leggibilità |
| --- | ---: | ---: | ---: |
| Prima versione | 7/10 | 6/10 | 7/10 |
| Seconda versione | 8/10 | 8/10 | 7/10 |

Un subagente ha giocato con i comandi e l'immagine del gioco, senza mappa, codice o indicazioni sul segreto. Gli anelli che scendevano sotto il molo lo hanno fatto frenare. La curva della scia verso sinistra lo ha convinto a voltarsi. Ha trovato lo scudo, ma al ritorno è scivolato quattro volte prima di uscire con uno Spin Dash.

Sul nuovo fondale si riparte da fermi. Al secondo giro lo stesso revisore ha scoperto la camera asciutta e il getto che sbuca sopra la strada. Correggendo in volo ha trovato un altro appoggio ed è riuscito a conservare lo scudo. La parete accanto al premio gli sembrava ancora piena. Dopo il voto è stata aperta una finestra di cielo in corrispondenza della corrente e la balconata è stata allungata per accogliere anche chi tiene premuta la destra.

I [test con i tre personaggi](../web/tests/tideCave.test.ts) controllano separatamente la corsa sul molo, lo sgancio tardivo, l'uscita in corrente, la rinuncia da fermi, la secca, il percorso dallo scudo alla balconata e i due accessi allo stesso anello gigante. Resta la prova del proprietario, soprattutto sulla voglia di rientrare nella grotta quando conosce già il premio.

## Confronto

| Misura | [Tre Act originali](RIFERIMENTI_LEVEL_DESIGN.md) | Vecchia campagna | Ridisegno |
| --- | ---: | ---: | ---: |
| Lunghezza in px | 7.360–16.384 | 8.320–14.912 | 18.176–22.272 |
| Altezza usata in tile | 50–124 | 13–44 | 57–74 |
| Escursione media per schermata in tile | 18–71 | 2,6–11 | 25,6–33,1 |
| Anelli ogni 1.000 px | 12–23 | 10,6–27 | 16,6–23,2 |
| Nemici ogni 1.000 px | 1,4–4 circa | 0,7–1,5 | 1,5–2,7 |

Angel Island, Emerald Hill e Green Hill Mania danno un ordine di grandezza. Per ogni schermata da 424 px ho misurato la distanza fra il 3° e il 97° percentile delle quote di [actMetrics](../web/src/game/actMetrics.ts). Ponti sottili e campioni ogni 16 px rendono il confronto approssimativo.

Come nella Baia degli Aquiloni, un gesto deve cambiare la destinazione. Durante la revisione ho provato i 78 bivi di `Course.fork` con [StageSim](../web/src/game/stageSim.ts). Partendo otto tile prima con Sonic, ho ottenuto almeno tre fotogrammi di appoggio su ciascuno dei due percorsi, variando rincorsa, salto e attesa. In Foundry 2 il pistone a 195 si bloccava sotto la volta. Dopo il taglio della volta, chi si ferma sale e chi corre passa sotto.

## Pagelle

Coordinate orizzontali in tile.

| Act | Precedente | Bozza | Riesame | Elemento decisivo o correzione |
| --- | --- | --- | --- | --- |
| Emerald Coast 1 | 6,5/6,5/6,5 | 8/8/8,5 | 8/8/8,5 | Sgancio anticipato dall’aquilone verso il balcone |
| Emerald Coast 2 | 5,5/5/5,5 | 8/6/8,5 | 8/8/8,5 | Atterraggi liberati, Sonic da 93,6 a 54,7 s |
| Hydro Ruins 1 | 6/6/6 | 8/7/8,5 | 8/8/8,5 | Segnapunti riposizionati, sentinella rimossa dall’arco a 844 |
| Hydro Ruins 2 | 6,5/4,5/6 | 8,5/6/8,5 | 8,5/7,5/8,5 | Tails supera l’uscita del sifone a 187 |
| Volcano Foundry 1 | 6/4/4,5 | 8/8/8 | 8/8/8 | Il pistone porta sulla passerella |
| Volcano Foundry 2 | 6,5/4,5/5,5 | 8,5/7/8,5 | 8,5/8/8,5 | Pistone liberato, segnapunti spostato a 727 |
| Frost Glacier 1 | 5,5/4/5,5 | 7,5/8/8,5 | 7,5/8/8,5 | Lastre cedevoli, rilanci in parte prevedibili |
| Frost Glacier 2 | 6/6,5/6 | 8/7,5/8,5 | 8/8/8,5 | Salto all’indietro verso il balcone segreto |
| Verdant Jungle 1 | 6/6/6 | 8/8,5/8 | 8/8,5/8 | Dall’amaca alla liana sopra il vuoto |
| Verdant Jungle 2 | 6/6,5/6 | 8,5/8/8,5 | 8,5/8/8,5 | Serratura oltre la porta, ritorno tra i pendoli |
| Mirage Desert 1 | 5,5/6/5,5 | 8/6/8 | 8/8/8 | Approdi sgombri, Knuckles da 76,5 a 47 s |
| Mirage Desert 2 | 5,5/6,5/5,5 | 8,5/7/8,5 | 8,5/8/8,5 | Chiuse, segnapunti accessibile e rilancio finale |
| Neon Metropolis 1 | 5,5/4/5,5 | 8,5/7/8,5 | 8,5/8/8,5 | Terzo segnapunti dopo i respingenti |
| Neon Metropolis 2 | 6/6,5/5,5 | 8,5/6,5/9 | 8,5/8,5/9 | Eliminata la sosta di 13,8 s a 300 |
| Orbital Fortress 1 | 6/5,5/5,5 | 8/4/8,5 | 8/8/8,5 | Tubo oltre il giro che bloccava tutti a 651 |
| Orbital Fortress 2 | 6/4/5,5 | 8,5/7/8,5 | 8,5/7,5/8,5 | Ripristinati due segnapunti saltati da tutti |

## Verifiche e limiti

In Chromium la prova configura [runBot](../web/src/game/autoRunner.ts) con zero anelli iniziali, solo quelli raccolti e un limite di 14.000 fotogrammi. Prima raggiungevano il traguardo o il boss 39 corse su 48. Con la nuova campagna ne passavano 47. Tails moriva a 729 in Hydro Ruins 1. Dopo aver liberato l'uscita dall'acqua abbiamo ripetuto l'Act con i tre personaggi. Abbiamo riprovato anche gli Act interessati dagli ultimi aggiustamenti a soffitti, anelli e monitor.

**48/48 attivazioni del boss, 144/144 segnapunti**, zero morti e zero teletrasporti. Da 41,6 a 73,3 secondi per Act, escluso il combattimento. La somma dei sedici percorsi automatici con Sonic è di circa 15 minuti. In una prova con giocatori darei priorità alla leggibilità dei bivi e ai dieci colpi subiti da Sonic in Hydro Ruins 2.

Sui 120 confronti fra coppie ho cercato tratti identici di 52 colonne, ignorando la quota iniziale e i profili con meno di quattro variazioni distinte. Prima il 41,9% di Mirage Desert 2 coincideva con Orbital Fortress 2. Dopo il ridisegno, nessuna corrispondenza. Su finestre di 26 colonne il massimo scende dal 48,3% fra i due Jungle al 3,9% fra i due Ruins. La misura riguarda solo la geometria.
