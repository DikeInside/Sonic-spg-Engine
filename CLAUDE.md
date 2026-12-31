@AGENTS.md

## Grotta delle maree · [#6](https://github.com/DikeInside/Sonic-spg-Engine/issues/6)

Primo intervento sull'esplorazione dopo il riscontro sui corridoi. In [tides.ts](web/scripts/tides.ts) cerca `tideCave` e la seconda traiettoria di `act1` (`76b6348`). Il tratto è compreso fra i segnapunti 320 e 564. Per provarlo nell'editor apri il template Z1 Emerald Coast Act 1, clicca a un terzo della minimappa, riporta il cursore al centro dell'area di gioco e premi F7. La Baia resta tra i livelli di prova.

- Prima di intervenire leggi la [prova alla cieca](docs/REVISIONE_CAMPAGNA.md#grotta-delle-maree). Per ora il giudizio decisivo è quello del proprietario. Verificare che si veda la seconda corrente e che valga la pena tornare senza il premio.
- Sotto la secca il fondale sale al massimo di una tile ogni otto. Una pendenza maggiore lasciava chi si fermava in balia dello scivolamento. Conservare il tratto di acqua calma sotto le assi e il varco sotto il getto. Il cielo fra le rocce segnala le aperture. I decori di costa `tide_shell` e `tide_coral` sono anche nella palette (`da793bf`).
- Record e fantasmi di `act1` usano v3.1 (`d224c37`). Il tempo v3 resta storico per il primo Act e valido per gli altri quindici. Nessuna migrazione per Continua o per gli slot.

Da `web/`, dopo aver controllato che il JSON sia libero da modifiche da conservare, rigenera solo il primo Act. Le [24 prove](web/tests/tideCave.test.ts) usano il punto di partenza di F7 senza protezione né anelli iniziali.

```bash
CAMPAIGN_WRITE=act1 npx vite-node scripts/writeCampaign.ts
npx vitest run tests/tideCave.test.ts tests/campaignJson.test.ts tests/campaignRoutes.test.ts tests/waterRules.test.ts tests/campaignArt.test.ts tests/runRecords.test.ts
npm run build
```

## Campagna v3 del 31 dicembre 2026

Il proprietario ha apprezzato la Baia e ha chiesto di ripensare tutti gli Act. La campagna attiva è il ridisegno `0006860`. La Baia, il Capo e la prova a blocchi restano separati. La [giuria](docs/REVISIONE_CAMPAGNA.md) ha rimandato dieci mappe alla prima prova e ha ammesso tutte e sedici al riesame.

- **Da giocare**. Aprire [Neon Metropolis 2](https://dikeinside.github.io/Sonic-spg-Engine/map.html?act=neon2) per il pozzo dei ripetitori e la linea di ritorno. In [Jungle 2](https://dikeinside.github.io/Sonic-spg-Engine/map.html?act=jungle2) aspettare tre rimbalzi sull'amaca alla colonna 620. In Hydro Ruins 2 verificare se i colpi in uscita dai sifoni sono leggibili. In Glacier 1 valutare quanto risultano prevedibili i rilanci.
- **Modifica**. Gioco, editor e mappa aprono `web/src/game/levels/*.json`. Lavorando nell'editor si può salvare in uno slot privato. Se si salva sull'Act in sviluppo, riportare la modifica anche nel disegno corrispondente prima di riesportarlo. Il test di parità segnala ogni differenza.
- **Disegno**. [Course](web/scripts/course.ts) lavora in tile da 16 px. [Tides](web/scripts/tides.ts) contiene costa e rovine, [Machines](web/scripts/machines.ts) fonderia e fortezza, [Wild](web/scripts/wild.ts) ghiacciaio e giungla, [Mirages](web/scripts/mirages.ts) deserto e città. I costruttori v2 conservano metadati e parametri dei boss. Le prove storiche sulle coordinate precedenti passano da `buildCampaignV2Stage` (`feaa86a`).
- **Aspetto**. I 16 [decori animati](web/src/gfx/campaignArt.ts) hanno otto fotogrammi e un punto di appoggio al centro della base (`a7ab1ce`). Sono selezionabili nell'editor. Con Riduci lampi restano fermi.
- **Compatibilità**. L'ordine della campagna e gli id non cambiano. Le classi di record e fantasmi sono separate per tracciato (`a973713`). I risultati precedenti rimangono nello storico. Continua e gli slot dell'editor conservano i loro dati.
- **Prove**. [campaignRoutes](web/tests/campaignRoutes.test.ts) impone partenza senza anelli, una sola vita, nessun salto avanti del bot, tre segnapunti e attivazione del boss con ogni personaggio. [wildRoutes](web/tests/wildRoutes.test.ts) controlla i quattro accessi segreti con i tre eroi (`137f8bf`). La corsa di riferimento finisce all'attivazione del boss.
- **Due accorgimenti per le prove**. Chiamare `registerBuiltinPlugins()` prima di simulare un Act, altrimenti mancano anche gli aquiloni. [stageSim](web/tests/stageSim.test.ts) verifica il recupero del compagno a ±6 e ±12 px per passo. Nella Fortezza il campo gravitazionale può essere largo al massimo 512 px (32 tile). In `orbit` indicare il centro, così i segnali restano sui bordi anche dopo un salvataggio nell'editor.

Dalla cartella `web/`, il comando seguente **sovrascrive soltanto il JSON di Neon 2**. Verificare prima le modifiche locali. Usare `all` solo se si stanno ricostruendo tutti gli Act.

```bash
CAMPAIGN_WRITE=neon2 npx vite-node scripts/writeCampaign.ts
npx vitest run tests/campaignJson.test.ts tests/campaignRoutes.test.ts tests/wildRoutes.test.ts tests/campaignArt.test.ts tests/drops.test.ts
npm run build
```

## Prototipi e salvataggi del 31 dicembre 2026

- **Baia degli Aquiloni** (Codex, `ac8828a`). Nell'editor scegli TEMPLATE → LIVELLI DI PROVA → BAIA DEGLI AQUILONI (PROVA). F5 avvia, F2 torna alla modifica, SALVA crea uno slot per la copia. [Mappa](https://dikeinside.github.io/Sonic-spg-Engine/map.html?act=demo:kite-bay) · [sorgente](web/src/game/levelKiteBay.ts) · [prove](web/tests/kiteBay.test.ts). Provare prima lasciandosi trasportare, poi saltando ai rombi di anelli (colonne 59 e 345) e infine saltando prima delle maniglie per scendere. L'obiettivo è capire se i bivi si leggono alla prima partita. I tre tragitti si distinguono alle colonne 90 e 389.
- **Emerald Coast a blocchi** (terreno `d263277`, correzioni `d10d921`). [Mappa](https://dikeinside.github.io/Sonic-spg-Engine/map.html?act=demo:coast-blocks) · [tavolo](docs/TAVOLO_CAPO.md). È l'Act intero da giudicare. Il Capo scavato V3 rimane per confronto. Verificare in particolare la caduta dal pontile a (388,47) e le molle 103, 258, 432 e 564. Aspettare il giudizio del proprietario prima di trasferire un prototipo in campagna.
- **Salvataggi e menu** (`afdaf4a`, `615a3ad`). Solo Nuova partita e Continua impostano `adventure`. Conservare questa informazione al riavvio e al cambio di Act. Un record valido da Scegli livello non autorizza a scrivere su Continua. La prima voce di Livelli di prova deve partire anche con Invio immediato. Vedi anche le [verifiche del 25 dicembre](ROADMAP.md#verifiche-tecniche-del-25-dicembre-2026).

Per ripetere le verifiche mirate, eseguire questi comandi da `web/` con Node 26 e le dipendenze installate.

```bash
npx vitest run tests/kiteBay.test.ts tests/coastBlocks.test.ts tests/menuPages.test.ts tests/runRecords.test.ts
npm run build
```

Per il controllo nel browser usare un profilo temporaneo. Preparare una partita avanzata, rigiocare il primo e l'ultimo Act da Scegli livello e controllare che Continua sia invariato. Controllare anche il caso opposto completando un Act di Avventura.
