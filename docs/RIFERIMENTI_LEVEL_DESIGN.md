# Riferimenti di level design: tre primi Act misurati

Studio del 19/12/2026 (Milestone 7, «Dopo la prova del proprietario»). Si sono misurati tre primi Act dei Sonic
classici con gli stessi numeri che la pagina della mappa intera ([`web/map.html`](../web/map.html), misure in
[`web/src/game/actMetrics.ts`](../web/src/game/actMetrics.ts)) prende sui nostri, per capire di quanto il nostro
Act 1 si discosta e in che direzione. Si prendono numeri e principi, mai disegni: nessuna mappa entra nel
repository e nessun tratto si ricopia.

Gli Act misurati:
- **Angel Island Act 1** (Sonic 3 & Knuckles);
- **Green Hill Act 1** (Sonic Mania);
- **Emerald Hill Act 1** (Sonic 2), al posto di Great Turquoise Act 1 di Sonic Triple Trouble 16-bit: di quel
  fan game non si è trovata una mappa intera su siti che si possono leggere senza superare controlli anti-bot.

## Come si è misurato

Le mappe sono le immagini intere degli Act di The Video Game Atlas (vgmaps.com), guardate nel browser e mai salvate.

- **Strade sovrapposte**: un pavimento con almeno 32 px liberi sopra (2 tile, come in `actMetrics.ts`) e almeno
  12 px di spessore, che continua nelle colonne vicine; contato su colonne di 8 px. Per ogni schermata vale il numero
  che il 90% delle sue colonne non supera. In Angel Island il fogliame copre il cielo e le strade si sono contate a
  occhio.
- **Altezza**: l'altezza usata va dalla strada più alta alla più bassa di tutto l'Act. La distanza per schermata va
  dalla strada più alta alla più bassa dentro una schermata (dal 3° al 97° percentile).
- **Anelli**: cerchi gialli vuoti riconosciuti dal colore e ricontrollati a occhio. Un gruppo è fatto di anelli a
  meno di 40 px l'uno dall'altro (`RING_GROUP_GAP`), come per i nostri.
- **Monitor e nemici**: riconosciuti dal colore e contati su fogli di ritagli. I nemici sono una stima (±10%).
- I conti «ogni 1000 px» non dipendono dalla larghezza dello schermo: 320 px su Mega Drive, 424 in Mania e da noi.
  Le quote di schermate con più strade sì: in una schermata larga ci stanno più strade.
- Le nostre strade contano anche piattaforme sottili, ponti e mensole, che nelle mappe dei riferimenti spesso non
  passano la regola dei 12 px: la nostra quota di schermate con due o tre strade, semmai, è sopravvalutata.

## I numeri

| | Angel Island 1 | Green Hill 1 (Mania) | Emerald Hill 1 | Emerald Coast 1 (nostro) |
| --- | --- | --- | --- | --- |
| Lunghezza | 7.360 px | 16.384 px | 10.816 px | 14.912 px |
| Schermo | 320×224 | 424×240 | 320×224 | 424×240 |
| Altezza usata | 50 tile (3,6 schermate) | 124 tile (8,3 schermate) | 60 tile (4,3 schermate) | 27 tile (1,8 schermate) |
| Distanza fra strada alta e bassa, media per schermata | 25 tile (33 dove le strade sono più di una) | 71 tile | 18 tile | 10 tile |
| Schermate con 1 / 2 / 3 o più strade | 22% / 26% / 52% | 13% / 51% / 36% | 58% / 36% / 6% | 36% / 53% / 11% |
| Anelli | 90 | 376 | 194 | 402 |
| Anelli ogni 1000 px | 12 | 23 | 18 | 27 |
| Gruppi di anelli · anelli per gruppo · gruppi di un anello solo · gruppo più grande | 50 · 1,8 · 66% · 7 | 160 · 2,4 · 54% · 30 | 81 · 2,4 · 58% · 10 | 121 · 3,3 · 55% · 26 |
| Schermate con 0–2 anelli | 39% | 13% | 36% | 8% |
| Monitor (ogni 1000 px) | 8 (1,1) | 26 (1,6) | 12 (1,1) | 5 (0,34) |
| Nemici (ogni 1000 px) | 10 (1,4) | circa 65 (4,0) | circa 30 (2,8) | 18 (1,2) |
| Tipi di nemico | 3 | 6 | 3 | 5 |
| Segnapunti | non contati | non contati | 3 | 3 |

In tutti e tre i riferimenti gli anelli vicini distano quasi sempre 24 px (in Mania anche 20); i gruppi di un anello
solo sono anelli disposti ad arco sopra un salto, lungo un loop o una diagonale.

## Cosa insegnano

1. **L'altezza è il difetto più grande.** I riferimenti usano da 3,6 a 8,3 schermate di altezza, noi 1,8. Conta
   anche dentro la schermata: la strada alta e la bassa distano in media da 18 a 71 tile, da noi 10. A più di mezza
   schermata di distanza chi corre su una strada non vede l'altra e sceglie davvero dove andare. In più di metà
   delle nostre schermate la strada più alta e la più bassa distano 10 tile o meno, e si vedono insieme.
2. **Il ritmo delle strade.** Angel Island ed Emerald Hill aprono con una strada sola (3 e 6 schermate), Mania con
   due strade lontane. Poi viene un cuore con più strade: in Angel Island tre in metà delle schermate, in Mania
   (schermate 9–23) un intreccio verticale di quattro strade che va dal cielo al fondo della mappa. Angel Island e
   Mania chiudono con una o due strade prima del boss. Emerald Hill ha quasi sempre una o due strade, ma sale e
   scende per 60 tile: anche una strada sola può usare l'altezza.
3. **Gli anelli.** Ne abbiamo più di tutti (27 ogni 1000 px, contro 12–23), quasi tutti sulla strada che si vede, e
   in gruppi più grossi (3,3 per gruppo, contro 1,8–2,4). Nei riferimenti molte schermate hanno 0–2 anelli (più di un
   terzo in Angel Island ed Emerald Hill), e ogni tanto una ne ha 13–30 come premio. Le file sono per lo più di 3–5
   anelli. Il gruppo grande è uno solo ed è fuori strada (in Mania un triangolo di 30 anelli in alto).
4. **I monitor.** Ne abbiamo meno dei riferimenti, e ne avevamo meno anche prima del taglio del 16/12 (`b35ba7b`):
   nel nostro Act 1 erano 11 (0,74 ogni 1000 px), oggi sono 5 (0,34), contro 1,1–1,6. Il numero quindi non era il
   difetto. Può esserlo il posto: in Emerald Hill, l'unico Act in cui si è guardato ogni monitor, circa metà sta su
   una sporgenza, su una cima o sulla strada alta (tre insieme in cima); dei sei tolti dal nostro Act 1, almeno
   quattro erano sul pavimento della strada principale. Oppure nella prova «schermi e potenziamenti» voleva dire
   altro (lo nota anche la ROADMAP). Il 19/12/2026 il proprietario ha risposto che gli sembravano troppi comunque:
   il pilota ne terrà meno dei riferimenti, sempre fuori dalla linea della corsa, come premio.
5. **I nemici.** Ne abbiamo 1,2 ogni 1000 px. Angel Island ne ha 1,4, Emerald Hill 2,8, Mania 4,0. I tipi non
   mancano (noi 5, Angel Island ed Emerald Hill 3): manca il numero, e il posto. Nei riferimenti ogni tipo sta dove
   il suo modo di muoversi conta: sulle palme, in volo sopra i salti, nelle cascate, a terra.
6. **La lunghezza va bene.** I 14.912 px del nostro Act 1 stanno nella fascia dei riferimenti (7.360–16.384).

## Il ritmo: tre Act di Sonic 2 misurati correndo

Il 25/12/2026, giocata la prima versione del «capo scavato», il proprietario ha detto che i livelli di Sonic hanno più
dinamismo e verticalità. Le misure sopra guardano la mappa ferma e non lo spiegavano, quindi il 26/12/2026 si è misurata
la corsa. Lo stesso giocatore automatico (tiene la destra, senza nemici né monitor) attraversa tre Act di Sonic 2 e le
versioni del Capo, con la nostra fisica. Le mappe sono servite solo per misurare, fuori dal repository: qui restano i
numeri. Un «evento» è un cambio di quota di almeno 3 tile, uno stacco o un atterraggio, un giro della morte,
un'inversione di direzione.

| Misura | Emerald Hill 1 | Emerald Hill 2 | Aquatic Ruin 1 | Capo, prima versione | Capo, seconda versione | Capo, terza versione |
| --- | --- | --- | --- | --- | --- | --- |
| Voli ogni 10 s | 3,2 | 3,1 | 3,2 | 1,0 | 2,9 | 4,7 |
| Tempo in aria | 32% | 47% | 32% | 19% | 31% | 44% |
| Eventi ogni 10 s | 14,2 | 18,9 | 17,9 | 6,8 | 14,7 | 18,5 |
| Inversioni di direzione ogni 10 s | 2,3 | 6,3 | 5,5 | 0 | 4,3 | 3,6 |
| Tile fra il pavimento più alto e il più basso | 50 | 63 | 77 | 70 | 103 | 103 |

In Emerald Hill 2 il giocatore automatico non arriva in fondo: i suoi numeri valgono per la parte percorsa. Le inversioni
comprendono anche i passi indietro del giocatore automatico quando prende la rincorsa.

Cosa insegna:

- **Pezzi corti che si lanciano l'uno nell'altro.** Negli originali si vola tre volte ogni dieci secondi. Il Capo di prima
  era una sola grande onda: bella da vedere, ma ci succedeva una cosa sola.
- **Pendii dritti con tratti piani in mezzo**, non curve continue: è il cambio di pendenza che si sente correndo.
- **Si torna anche indietro.** Un cambio di direzione dentro la roccia dà più strada nello stesso spazio, e fa girare lo sguardo.
- **La strada alta è fatta di pezzi staccati.** Chi sbaglia non muore: cade sulla strada sotto.

## La forma della roccia: quattro Act di Sonic Mania

Il 30/12/2026, provata la seconda versione del Capo, il proprietario ha detto che va meglio ma si può ancora migliorare, e
ha chiesto di studiare Sonic Mania e Sonic Triple Trouble 16-bit. Si sono guardate le mappe intere di Green Hill 1 e 2,
Studiopolis 1 e Hydrocity 1 (vgmaps.com), tenute solo in una cartella temporanea fuori dal repository. Di Triple Trouble
16-bit non si è trovata, di nuovo, nessuna mappa intera.

Green Hill è la zona più vicina alla nostra e si è misurata con lo stesso righello del Capo: la mappa ridotta a celle di
8 px, piene o vuote. Un «pezzo» è un tratto di pavimento lungo almeno 32 px con 32 px liberi sopra, che continua finché il
dislivello fra una cella e l'altra non supera gli 8 px. Nelle mappe di Mania i pieni si riconoscono dal colore: qualche
pezzetto è rumore, quindi i loro numeri vanno presi come ordine di grandezza. I giri della morte non contano.

| Misura | Green Hill 1 | Green Hill 2 | Capo, seconda versione | Capo, terza versione |
| --- | --- | --- | --- | --- |
| Pezzi di pavimento ogni 1000 px | 15,6 | 12,5 | 3,7 | 9,2 |
| Lunghezza di un pezzo, mediana | 96 px | 128 px | 428 px | 216 px |
| Strade una sopra l'altra, in media | 2,7 | 2,2 | 2,0 | 2,8 |
| Pezzi visibili in una schermata, in media | 2,1 | 1,9 | 1,2 | 1,7 |
| Schermate con uno o due pezzi soltanto | 69% | 75% | 99% | 84% |

Cosa insegna:

- **La corsa era a posto, la roccia no.** Il ritmo del Capo è vicino a quello di Sonic 2 (vedi sopra), ma le strade sono
  gallerie lunghe scavate in un blocco solo. In Green Hill la stessa corsa passa su pezzi corti: colonne, terrazze, tetti.
- **Le curve sono riservate ai pezzi speciali** (giri della morte, tunnel a S, quarti di cerchio). Il resto è fatto di
  colline basse, pareti dritte e pance a gradini. I nostri soffitti ondulati sembrano grotte disegnate a mano libera.
- **Le sporgenze sono attaccate alle pareti**, e le mensole sospese vanno in file di tre o più a distanze uguali: sono una
  strada, non briciole.
- **I buchi uniscono le strade.** Una spaccatura nel pavimento si salta correndo; chi va piano cade su un'altra strada, e
  non è una punizione.
- **I bivi si vedono.** In Hydrocity la strada si apre in due rampe nello stesso punto, una su e una giù. In Studiopolis le
  strade sono nastri sottili sospesi, che entrano ed escono dai palazzi: fra una strada e l'altra c'è aria, non roccia.

La terza versione del Capo applica questi principi: i pezzi sono più del doppio e lunghi la metà. Resta sotto Green Hill, dove
però il conto comprende qualche pezzetto di rumore.

## Obiettivi per il pilota rifatto

Una proposta, da confermare giocando un pezzo alla volta. I numeri si controllano sulla pagina della mappa e, una
volta approvato il pilota, possono diventare un test.

| Misura | Emerald Coast 1 oggi | Obiettivo |
| --- | --- | --- |
| Altezza usata | 27 tile | 55–80 tile (3,5–5 schermate); il livello passa da 64 a 90–110 righe (il limite è 256) |
| Distanza fra strada alta e bassa | 10 tile in media | almeno 20 in media, almeno 15 dove le strade sono due |
| Schermate con 1 / 2 / 3 o più strade | 36% / 53% / 11% | circa 25% / 40% / 35%, con inizio e fine a una strada |
| Anelli | 27 ogni 1000 px, gruppi di 3,3 | 12–18 ogni 1000 px; un terzo delle schermate con 0–2; file di 3–5 a 24 px; un solo gruppo grande, fuori strada |
| Monitor | 0,34 ogni 1000 px | pochi: circa 0,3 ogni 1000 px (al più 2 per pezzo), tutti fuori dalla linea della corsa, come premio (deciso con il proprietario il 19/12/2026; i riferimenti ne hanno 1,1–1,6) |
| Nemici | 1,2 ogni 1000 px | 2–3 ogni 1000 px, ogni tipo dove il suo modo di muoversi conta |
| Segnapunti | 3 | come ora |
