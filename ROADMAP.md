# Roadmap — Sonic 3 & Knuckles 1:1 SPG Engine

Questo documento traccia lo stato delle milestone principali del progetto (in corso e pianificate per le fasi successive).

---

## Milestone 1 & 2 — Campagna, Gimmick, Badnik, Audio Studio & Juice 16-bit *(Completata — commit `46a717a`, 04/12/2026)*

Tutte le voci qui sotto sono implementate e coperte dalla suite Vitest (32 test).

### Blocco 1 — Contenuti & Varietà di Gioco
- **Zone 2 Act 2 (`Hydro Ruins Act 2`)** con livello d'acqua aperto per il Water Skimming, labirinto sommerso, 2 loop 360° in pietra e nuovo Boss finale **Eggmobile Poseidon** (raggio laser verticale telegraphed + onde d'urto + Fase 2 infuriata, arena bloccata 1:1 a 424px + Animal Capsule).
- **4 Nuovi Badnik 16-bit** (sprite ufficiali Orbinaut):
  - `Coconuts` (scimmia sulle palme che lancia noci paraboliche)
  - `Newtron` (camaleonte mimetico che si materializza e spara dardi)
  - `Sol` (sfera solare con 4 palle di fuoco orbitanti)
  - `Masher` (piranha saltante nei ponti di Hydro Ruins)
- **3 Nuovi Gimmick iconici**:
  - **Pinball Bumper** (`spr_bumper` + `snd_bumper.wav`) con rimbalzo radiale 7.0 px/f
  - **Blocchi Spingibili** (`spr_pushable_block` / `spr_pushable_block_tsz` + `snd_push.wav`) con gravità per segreti e passaggi
  - **Starpost Bonus Portal + Pinball Bonus Stage** (toccando un checkpoint con ≥ 25 Ring si apre il cerchio di stelle `spr_star_post_star` verso la camera bonus a bumper per guadagnare Ring e Scudi!)
- **Campagna completa & Finale (`Ending` / `Good Ending`)**: schermata finale dedicata con variante **Super Sonic + 7 Chaos Emeralds** quando si raccolgono tutti e 7 gli Smeraldi.

### Blocco 2 — Juice 16-bit, Audio Studio & Mobile
- **Audio Studio 16-bit Mega Drive**: tracce `.ogg` dedicate per Data Select, Stage, Boss, Special Stage, Bonus Stage, Super Sonic, Drowning, Act Clear, Game Over, Emerald Victory + nuovi SFX (`bumper`, `push`, `water_trail`).
- **Transizioni continue Act 1 → Act 2**: passaggio fluido in corsa stile *Sonic 3 & Knuckles / Mania* senza tagli al nero, con Title Card in sovrimpressione sul gioco vivo.
- **Water Skimming & Micro-Juice**: corsa a pelo d'acqua ad alta velocità con scia animata `spr_water_trail`, polvere in frenata deterministica, sbuffi d'atterraggio e caustiche subacquee animate.
- **Controlli Touch per Mobile/Tablet**: D-Pad + Salto + Pausa traslucidi attivati solo su dispositivi touch (zero ingombro su desktop).

---

## Milestone 3 — Level Editor v3 ("Sonic Studio") & Zone 3 *(Completata — 05/12/2026)*

Tutte le voci qui sotto sono implementate e coperte dalla suite Vitest (66 test alla chiusura della milestone).

### Level Editor v3
- Piazzamento e configurazione **Boss** (Eggmobile Wrecker, Giganorbi, Eggmobile Poseidon, Eggmobile Inferno: tipo, HP, nome, arena bloccata di 1 schermata, trigger) e **Animal Capsule** direttamente dall'Editor, con finale a scelta tra cartello nascosto e capsule.
- **Inspector proprietà oggetto selezionato**: direzione Dash Pad e molle, ampiezza/velocità piattaforme mobili, lunghezza ponti, maglie del pendolo, pattuglia dei Badnik, nastri e getti di fiamma, **nome personalizzato del livello** e altezza della lava.
- **Slot multipli di salvataggio custom** (fino a 8) in `localStorage` con anteprima miniatura.

### Zone 3 — Volcano Foundry
- Nuovo bioma `foundry` con texture e sprite pixel-art generati in codice, parallax di vulcani e acciaierie, ciminiere e colate di lava; stile per bioma centralizzato in `biomeStyle.ts`.
- Nuovi gimmick: **lava solida che brucia**, **nastri trasportatori**, **getti di fiamma** a ritmo configurabile.
- **Volcano Foundry Act 1** (330 tile) con 2 loop 360°, rotta alta con Giant Ring e Boss finale **EGGMOBILE INFERNO** (bombe di magma che si spaccano in palle di fuoco + lanciafiamme radente).
- Campagna estesa: Hydro Ruins Act 2 → Volcano Foundry → Finale; card `FOUNDRY` nel Data Select (`Tab`), musica dedicata, template e strumenti nell'Editor.

### Level Select & strumenti di test
- **Level Select** (`L` da Title, Data Select e Pausa; Select del gamepad) generato dal registro `stages.ts`: tutti gli Act, Special Stage e Bonus Stage, scelta del personaggio.
- Partenza **`ARENA BOSS`** davanti al boss di ogni Act (vale anche per respawn e `RESTART ACT`) e modalità **`SUPER TEST`** (7 smeraldi + 50 Ring, non salvata).
- Correzione: Tails CPU non afferra più Super Sonic durante la trasformazione o in volo.

---

## Milestone 3.1 — Volcano Foundry Act 2 *(Completata — 06/12/2026)*

Implementata e coperta dalla suite Vitest (83 test in totale, di cui 15 dedicati all'Act 2).

- **Volcano Foundry Act 2** (360 tile, "il cuore della fornace"): caverna di magma con soffitto di stalattiti, ponte a nastro, corridoio di getti di fiamma, 2 loop 360°, fossa di piattaforme mobili con passerella alta, Giant Ring su una sporgenza segreta.
- Nuovo gimmick **"LA LAVA SALE!"**: pozzo di fuga in cui la lava risale (tremore + avviso a schermo) mentre si scalano 7 sporgenze; si ferma sotto le ultime due e ridiscende quando si raggiunge l'uscita. Si azzera al respawn, si cavalca con lo Scudo Fuoco, è salvato in `SonicLevelJSON` e regolabile dall'Inspector (tetto e velocità).
- Nuovo Boss finale **EGGMOBILE VULCAN** (8 HP): maglio a pressa con mira segnalata, schiacciamento, 2 onde d'urto di fuoco, finestra d'attacco mentre è incastrato a terra; in Fase 2 colpi più rapidi e massi dal soffitto.
- Campagna: Volcano Foundry Act 1 → Act 2 senza dissolvenza → Finale. La sequenza ora deriva dal registro `stages.ts` (`nextCampaignStep`), quindi le Zone future si concatenano da sole.
- Level Select, card `FOUNDRY 2` nel Data Select, template `FOUNDRY 2` e strumento `Vulcan` nell'Editor.
- Obiettivo della campagna: **8 Zone**, ognuna con un bioma proprio — raggiunto con la Milestone 4.

---

## Milestone 4 — Campagna completa a 8 Zone *(Completata — 06/12/2026)*

La campagna passa da 3 a **8 Zone (16 Act)**, ognuna con un **bioma proprio**, e si chiude con il Finale dopo l'Act 2 della Zona 8. Suite Vitest: **234 test** in totale, di cui 141 dedicati alle Zone 4–8 (`tests/zones.test.ts`).

### Zone realizzate
| Zona | Nome | Bioma | Gimmick nuovo | Boss Act 1 | Boss Act 2 |
| --- | --- | --- | --- | --- | --- |
| 4 | Frost Glacier | ghiaccio | Lastre di ghiaccio (aderenza ridotta, frenata lunga) | Eggmobile Frost (ghiaccioli segnalati, 3 in Fase 2) | Eggmobile Blizzard (palle di neve giganti e picchiata radente) |
| 5 | Verdant Jungle | giungla | Liane oscillanti (si afferrano in volo, si salta via con lo slancio) | Eggmobile Thorn (baccelli che esplodono in spine) | Eggmobile Mantis (cariche a falce da saltare, doppia in Fase 2) |
| 6 | Mirage Desert | deserto | Sabbie mobili (chi sta fermo affonda, chi cammina resta a galla) | Eggmobile Drill (scava sotto la sabbia ed erutta; immune quando è sepolto) | Eggmobile Pharaoh (scarabei a ricerca, geyser di sabbia; tempesta in Fase 2) |
| 7 | Neon Metropolis | città al neon | Piattaforme neon a tempo (accese → lampeggio → spente) | Eggmobile Disco (ventaglio di raggi neon) | Eggmobile Pinball (rimbalza nell'arena e carica il giocatore) |
| 8 | Orbital Fortress | fortezza in orbita | Campi anti-gravità e barriere laser (lo Scudo Fuoco non protegge) | Eggmobile Guardian (raffiche di plasma e mine) | **Eggmobile Omega**, boss finale (laser verticali, missili a ricerca, schianto) |

### Cosa è stato fatto
- **5 biomi nuovi** (`ice`, `jungle`, `desert`, `neon`, `fortress`) con texture, parallax, scenografie e musica dedicati.
- **Kit dei percorsi** (`levelKit.ts`): ogni Act ha i 3 percorsi (Alto con molle e sporgenze, Medio, Basso nelle valli sotto le passerelle), 2 loop 360°, 3 Starpost, un solo Giant Ring sul percorso alto e un'arena boss di 1 schermata. Le 10 ricette stanno in `levelZones.ts`.
- **6 gimmick nuovi** configurabili dall'Inspector e salvati in `SonicLevelJSON`: ghiaccio, liana, sabbie mobili, piattaforma neon, campo anti-gravità, barriera laser (variante del getto di fiamma).
- **10 boss nuovi** (`zoneBosses.ts`), ciascuno con una propria macchina a stati, mira segnalata, Fase 2 a ≤ 50% HP e uno strumento nella scheda BOSS dell'Editor.
- **Registro `stages.ts`**: 16 Act in ordine di campagna. Act 1 → Act 2 senza dissolvenza, fade verso la Zona successiva, **Finale dopo Orbital Fortress Act 2**.
- **Level Select a scorrimento** (8 righe visibili, frecce ▲ ▼) e **Data Select con scelta Zona + Act** (`Tab` cambia Zona, `▲ ▼` cambia Act).
- **Editor**: menu a tendina con i 16 template ufficiali, strumenti dei nuovi gimmick e boss, decorazioni per bioma; il cambio bioma passa per tutti e 8 i biomi.
- **Test per ogni Zona**: registrazione, struttura (loop, Giant Ring, Starpost, gimmick), assenza di fosse senza fondo, arena del boss, serializzazione, **attraversamento completo di ogni Act con Sonic e Knuckles**, fisica di ogni gimmick, Fase 2 e sconfitta di ogni boss, Inspector.

### Correzioni emerse dai test
- Atterrando su un oggetto solido (piattaforme, rocce, monitor) la velocità a terra ora riparte da quella in aria, invece di riprendere quella di prima del salto.
- Le lastre di ghiaccio più lunghe di 512 px non vengono più accorciate al salvataggio. Il limite nell'Inspector sale a 1024 px.
- Salvando un boss senza catena non viene più aggiunta una catena di 4 maglie al caricamento.

---

## Milestone 4.5 — Mania 16-bit Polish, Super Flight, Boss Fase 2 & Boss Rush *(Completata — 07/12/2026)*

Suite Vitest salita a **248 test** (valutazione critica interna **8.6 / 10** rispetto a *Sonic 3&K / Sonic Mania*).

- **Super Sonic autentico**: palette-swap CRAM pixel-exact (oro ciclico a 4 fasi + occhi rubino, zero filtri `sepia`) + `drawSuperPartner` per Super Tails/Knuckles + **Volo libero in 8 direzioni** con **Super Dash** e uscita/Drop Dash (`Giù + Salto`).
- **Biomi, Sprite & Meteo 16-bit**: overhaul tileset/parallax/auto-tiling Zone 4–8 + dither Bayer e 3° parallax su Volcano Foundry + bumper a tema per bioma + **meteo atmosferico zero-allocation** su tutti i biomi (neve/tormenta, brace lavica, pioggia cyber-neon, lucciole, sabbia, scariche orbitali) + Blue Newtron + animazione autentica `spr_knuckles_climb_ledge`.
- **Livelli espansi & Bivi esclusivi**: tutti i 16 Act portati a scala lunga (`520–680` tile) con altimetria dinamica e bivi segreti dedicati a **Knuckles** (muro rompibile + molla diagonale) e **Tails / Super Sonic** (Sky Cache alte).
- **Arene Boss dinamiche, Fase 2 Act 2 & Boss Rush**: arene a tema per i boss delle Zone 4–8, trasformazioni visive e telegraph Fase 2 su **tutti gli 8 boss Act 2** (incluso **Eggmobile Omega Phase 2 Dreadnought** e fix `fireball` su Poseidon/Omega) + modalità **Boss Rush** cronometrata (8 boss Act 2 di fila con record salvato).
- **Game Feel, Special/Bonus Stage & UI 16-bit**: Coyote Time (4f), Jump Buffer globale (5f, zero conflitto con abilità aeree), hitstop 2–3f + burst particelle terreno, Act Clear con pausa celebrativa (~1,6 s) e conteggio accelerato con skip istantaneo, busti Title Screen pixel-art Mega Drive animati a 3 frame + musica pre-menu immediata, Special Stage riallineato con 7 temi Smeraldo e Boost Smash, Bonus Stage con Pad-Flipper attivi / Bumper Combo / Perfect Bonus, UI 100% font bitmap 16-bit e **salvataggio Campagna persistente (`CONTINUE` / `NEW`)**.

---

## Milestone 5 — Framework Modulare & Pubblicazione Web *(Completata — 07/12/2026)*

Suite Vitest: **252 test** (`8` file) + build produzione pulita.

- **Core `engine/` zero-DOM & riusabile** ([web/src/engine/index.ts](web/src/engine/index.ts)): l'intera simulazione SPG a 60 Hz (`Player`, `TerrainMap`, `Camera`, `SonicAnimator`, `TailsSidekick`, `TILE`, `PHYS`) non ha alcuna dipendenza DOM/browser ed è esportata da un unico entry-point pulito.
- **Plugin API modulare** ([web/src/game/plugins.ts](web/src/game/plugins.ts)): registrazione runtime tipizzata di **Biomi** (`registerBiomePlugin`, risolti automaticamente da `biomeStyle()`; oggi senza effetto nel gioco, vedi «Rimasto aperto» della Milestone 6), **Badnik** (`registerBadnikPlugin`) e **Gimmick** (`registerGimmickPlugin`) in file autonomi.
  - *08/12/2026*: badnik e gimmick dei plugin, che prima si registravano soltanto, ora sono collegati a gioco (aggiornamento, collisioni, proiettili), disegno, editor (tavolozza, anteprima, Inspector, gomma), salvataggi, link condivisi e validazione. Esempi inclusi: Hopbot e Ventola ([web/src/game/builtinPlugins.ts](web/src/game/builtinPlugins.ts)).
  - *08/12/2026*: asset alleggeriti. Il build toglie da `web/dist` i file che il gioco non carica (sorgenti degli strumenti, tracce FM non collegate): il sito pubblicato passa da 68 a 39 MB, con un test che impedisce di escludere un file usato ([web/src/build/unpublishedAssets.ts](web/src/build/unpublishedAssets.ts)). Le musiche decodificate in memoria sono al massimo 3 (prima restavano tutte), e gli effetti che condividono un file lo scaricano una volta sola. Poi musiche ed effetti sono stati ricompressi in OGG Vorbis qualità 5 (da 34 a 10,6 MB, stessi campioni): il sito scende a circa 15 MB (da 68).
- **Specifica documentata `SonicLevelJSON`**: riferimento completo del formato v1, RLE terreno e share link `#level=` in [docs/SONIC_LEVEL_JSON.md](docs/SONIC_LEVEL_JSON.md).
- **Pubblicazione Web (GitHub Pages + VPS)**:
  - Asset URL relativi (`base: './'` + `assetUrl()` su `import.meta.env.BASE_URL`) per funzionare sia su root dominio sia su sottopercorso.
  - Workflow automatico GitHub Actions → GitHub Pages in [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml).
  - Guida deploy statico VPS (Nginx / Caddy) e script one-command in [docs/DEPLOY_VPS.md](docs/DEPLOY_VPS.md) e [scripts/deploy-vps.sh](scripts/deploy-vps.sh).

---

## Milestone 6 — Strumenti, contenuti originali e qualità *(Completata — 09/12/2026)*

Suite Vitest: **552 test** (`23` file) + build produzione pulita. Ogni punto è un commit a sé.

- **Asset alleggeriti** (`e8a0583`): il build pubblica solo i file usati, l'audio è in OGG Vorbis q5, al massimo 3 musiche decodificate in memoria. Sito pubblicato da 68 a 15 MB.
- **Sound Check** (`9516dde`): nelle Opzioni si ascoltano tutte le 26 musiche e i 51 effetti, con spettro dell'audio, durata e loop. Tocco e clic ora corrispondono anche in modalità 4:3, nei menu e nell'editor.
- **Editor: trascina, seleziona, copia e incolla** (`4ec3399`): ogni oggetto si trascina; una zona di tile si seleziona e si sposta, copia, taglia, incolla o svuota, e ogni modifica è un solo passo di Undo.
- **8 Badnik originali delle Zone** (`f39d279`), uno per bioma, scritti solo con la Plugin API: Gabbiadrone, Sentinella runica, Rotolascorie, Stalattibot, Ragnobot, Squalo delle dune, Strobodrone, Gravimina. Ognuno segnala l'attacco e lascia un momento chiaro per colpirlo.
- **4 gimmick originali delle Zone** (`5d2c2ee`): Pistone, Amaca, Zattera, Anello bussola. La Plugin API ora permette piani solidi, suoni e riquadri non quadrati nell'editor.
- **Livello di prova «Officina dei plugin»** (`82e40f7`), fuori dalla campagna: presenta i nuovi nemici e gimmick una cosa alla volta, prima in un punto sicuro, poi con una variante. Due correzioni del motore, verificate sui 16 Act della campagna: le spine non spingono più dentro il terreno, e chi sta sopra un oggetto rispetta i muri (unica differenza in campagna: in fondo a una fossa di lava di Volcano Foundry Act 2 l'eroe attraversava un muro).
- **Gioco offline** (`ca47185`): un service worker generato al build salva i file del gioco e scarica in sottofondo musiche ed effetti.
- **Accessibilità** (`519b20a`): tasti rimappabili (fino a 6 per azione) e opzione «riduci lampi e scossoni», che segue la preferenza di sistema.
- **Pixel art delle Zone 3–8** (`7206cbc`): murature con 5 tipi di blocco per ghiaccio, giungla e deserto, pannelli a quadrato latino per neon e fortezza, piastre e crepe di magma più varie nella Zona 3, nebulosa a dithering nella Zona 8. Le regole del piano (giunti, vicini, somiglianza fra file, medaglioni, crepe di giunti) sono coperte da test; il seme di ogni bioma si sceglie con `web/scripts/pick-masonry-seeds.ts`.
- **Riordino del codice** (`c5b2b4f`): i tipi degli oggetti in `objectTypes.ts`, l'aggiornamento degli oggetti diviso in circa 30 metodi e il loro disegno in 25, l'editor caricato solo alla prima apertura (`LazyLoader`: più aperture fanno un solo scaricamento, e dopo un errore si riprova) e il motore in un file a parte nel build (gioco 460 kB, editor 80 kB, motore 55 kB). Stato e disegno identici a prima sui 16 Act.
- **Documentazione**: guida ai plugin in [docs/PLUGINS.md](docs/PLUGINS.md), README aggiornato.

### Rimasto aperto
- Nel Sound Check la ripetizione del tasto tenuto premuto (tastiera e gamepad) manca, come in tutti gli altri menu.
- I plugin di bioma oggi non hanno effetto: un bioma nuovo non si sceglie nell'editor, nei livelli diventa Emerald e il suo stile non viene mai disegnato.
- Lo stelo del Pistone non è solido. (Stalattibot e Ragnobot sotto le isole: fatto nella Milestone 7.)
- Nelle fosse di Volcano Foundry restano 65 uscite dal mondo trovate con prove di caduta a tappeto (c'erano già prima).

---

## Milestone 7 — Zone vive e level design *(In pausa dal 10/12/2026: si riprende dopo la Milestone 8)*

Ordine deciso con il proprietario del progetto il 09/12/2026; il 10/12/2026, dopo il livello pilota, ha deciso di passare prima all'infrastruttura del motore e di riprendere il level design dopo. Ogni punto finito si spunta qui, con il suo commit.

- [x] **CI e sviluppo su Node 26 LTS**: versione in `.nvmrc`, letta anche dal workflow di GitHub Pages; azioni di GitHub aggiornate. (Il deploy di `d07759b` era fallito perché la CI usava Node 20, che non ha `navigator`: corretto in `9f9c44b`.)
- [x] **Nemici delle Zone nella campagna** (`8b679f3`): ognuno degli 8 Badnik plugin nella sua Zona (`campaignBadniks.ts`), 33 incontri, da uno a tre per Act (Neon Metropolis Act 1 e Orbital Fortress Act 1 nessuno). Il primo incontro della Zona è la presentazione (parametri dolci, in un tratto dove si arriva a terra e al più a 9 px/frame), poi i parametri normali nell'Act 1 e la variante difficile nell'Act 2; la difficoltà cresce parametro per parametro. Regola per tutti: nessuna trappola (niente monitor, muri, respingenti, segnapunti, fiamme, sabbie, piattaforme, altalene, liane, loop, anelli giganti o altri nemici attorno all'incontro; niente acceleratori, molle o tubi subito prima), con la portata vera di ogni nemico (lo Strobodrone vede a 180 px oltre la pattuglia, il Gabbiadrone picchia su chi vede a 60 px). Un anello gigante vicino all'incontro è una trappola: al ritorno dallo Special Stage l'eroe riappare lì, alla stessa velocità, addosso al nemico. Per liberare i posti, piccoli ritocchi ai livelli, al più due oggetti per incontro (tre per la presentazione): 24 in tutto. Tolti: 7 nemici classici, 8 acceleratori (dove subito dopo il nemico non c'era posto) e 3 respingenti. Spostati di poco: 3 acceleratori (subito dopo il nemico, sullo stesso pavimento), 1 segnapunti (dalla stessa parte dell'incontro, sul percorso) e 2 getti di fiamma (a 128 px fra loro, come prima). Nessun oggetto spostato scavalca un segnapunti: chi riparte da lì, anche per riprovare il boss, trova il tratto seguente come prima. Stalattibot e Ragnobot restano nell'inquadratura (al massimo 112 e 128 px sopra il pavimento), appesi al fondo disegnato di soffitti, isole (`864d72e`) o mensole aggiunte di 4 tile, lontane da anelli e oggetti. I test controllano posti, trappole sul livello ritoccato, ritocchi (anche che un acceleratore tolto non avesse posto), difficoltà e mensole. Un giocatore automatico attraversa tutti i 16 Act, partendo con 0, 11 e 23 frame di ritardo, e li confronta con il livello originale: stesso arrivo, nessun blocco, salto avanti o morte in più, nessun tratto di 400 px più lento di 1,5 s, segnapunti spostati ancora toccati. Non passa da tutti i posti degli acceleratori spostati (in Jungle Act 2 né dal vecchio né dal nuovo, in Orbital Fortress Act 2 non dal vecchio): un secondo giro parte accanto a ognuno e fa gli stessi controlli. Lo stesso giocatore, vulnerabile e con i nemici classici, non prende colpi nuovi a 9 px/frame o più (e 3 più che nel livello originale), né in aria o appena atterrato su una strada che prima non faceva: così è stato scartato un acceleratore spostato che a Orbital Fortress Act 1 lanciava l'eroe a 13,7 px/frame contro un Newtron mimetico, ed è stato tolto il Motobug su cui a Mirage Desert Act 1, senza l'acceleratore tolto, si atterrava dopo un monitor. I getti di fiamma spostati si passano come i due originali, misurati nello stesso tratto, con ogni attesa lungo un periodo intero (di corsa 40 attese su 140 contro 36, saltando 88 contro 88). Così sono stati scartati anche gli acceleratori tolti o spostati che servivano a un loop o alla laguna di Emerald Coast Act 2. Con script fuori dal repository: il giocatore automatico dei test entra nelle otto presentazioni a 5,7–8,3 px/frame; un secondo, che non salta i monitor, ci arriva di corsa al più a 7,7 px/frame, oppure rotolando dopo un suo spindash fatto molto prima (quattro su otto); una simulazione dell'incontro (corsa, salto, sosta) dà per ogni incontro almeno un modo di passarlo senza essere colpiti più di una volta su cinque.
  **Aperto** (da rifare con il level design dei singoli Act, che dovrà prevedere i posti per questi nemici):
  - Neon Metropolis Act 1 e Orbital Fortress Act 1 non hanno incontri, e lo Strobodrone e la Gravimina si presentano nell'Act 2 (al 14% e al 38% del percorso). A Neon, dove il percorso è libero, dalla piattaforma alta si cade davanti al drone a piena corsa (12 px/frame); a Fortress i posti liberi sono sopra un anello gigante, dopo un acceleratore che lancerebbe l'eroe contro un Newtron, o dove si arriva a 12 px/frame. Con piccoli ritocchi non ci sono altri posti giusti.
  - Presentazioni tardive: Hydro Ruins all'83% (l'acceleratore d'inizio Act serve dov'è), Volcano Foundry al 93% (prima c'è un corridoio di getti di fiamma), Mirage Desert al 67%. (Emerald Coast, che era all'82%, è sistemata dal livello pilota: ora al 18%.)
  - Pochi incontri: Volcano Foundry ne ha uno nell'Act 1 e uno nell'Act 2; Hydro Ruins e Mirage Desert due nell'Act 1, Emerald Coast due nell'Act 2 (prima della laguna ogni incontro in più rallenta l'attraversamento).
  - (Conteggio fatto prima del livello pilota.) 7 incontri su 33 stanno dove il giocatore automatico non passa (su strade alternative: non arriva entro la portata del nemico con i piedi a meno di 16 px dal suo pavimento); 8 se parte con 11 o 23 frame di ritardo.
  - Senza gli acceleratori tolti alcuni tratti si fanno più piano: il giocatore automatico attraversa Hydro Ruins Act 1 in circa 1,7 s in più (103–104 frame), Mirage Desert Act 1 in 1,7 s (102–104), Mirage Desert Act 2 in 0,9 s (49–55) e Jungle Act 2 in 0,8 s (38–47). A Mirage Desert Act 1 gli acceleratori tolti sono due e rallentano tutti e due; senza il primo si resta sulla strada bassa invece di volare su quella alta.
  - Mirage Desert Act 1, strada bassa: a 6963 si cade da una sporgenza su una salita di 26,7°. Con le fasce di atterraggio della SPG (Milestone 8, punto 3) l'eroe al massimo della corsa cade un po' più veloce di quanto corre, riparte all'indietro e il giocatore automatico si ferma (poi arriva più lento al loop di 7911). Eccezione documentata in `campaignBadniks.test.ts` (`KNOWN_STALLS`); da rifare con il level design.
  - La presentazione di Mirage Desert ha un nemico classico (motobug) 381 px prima, nello stesso schermo; la regola delle trappole guarda dove parte, ma il motobug cammina.
  - Alla presentazione della Gravimina (Orbital Fortress Act 2) chi salta da vicino viene colpito una volta su due (le punte sono fuori per più di metà del ciclo); di corsa o fermandosi no.
  - In Volcano Foundry Act 2 il getto di fiamma spostato più indietro colpisce il giocatore automatico con tutti e tre i ritardi (i due getti originali mai): lungo un periodo intero si passa come prima, ma l'altro getto spostato sta a 96 px dalla zona del Rotolascorie, e chi lo salta atterra vicino alla pattuglia.
  - Nell'Act 2 il nemico non è ancora combinato con il resto della Zona (gimmick e pericoli): oggi i posti lo tengono isolato, la combinazione va pensata con i nuovi livelli.
  - Volcano Foundry Act 2 non si attraversa con il giocatore automatico senza un salto in avanti, già nel livello originale (le fosse).
- [x] **Level design, livello pilota: Zona 1 Act 1** (Emerald Coast, `783ba6c`; disegno approvato il 10/12/2026). Nuovo costruttore in `levelEmeraldCoastAct1.ts`, 886 tile invece di 520, con le misure in `EMERALD_ACT1` (strati, tempi, isole, grotte, pozze) usate anche dalla campagna e dai test. L'idea è «salire e restare in alto», con le strade a strati: la strada alta sulle scogliere nei primi tre tempi, tenuta unita da ponti fino alla collina (acceleratori, il loop alto, l'anello gigante sulla sporgenza del cielo, che dalla spiaggia non si raggiunge), a cui si arriva saltando su piedistalli larghi con una molla in fondo, così chi tiene destra resta sulla spiaggia; la spiaggia ondulata, la strada principale; nel secondo tempo due grotte sotto la spiaggia, lente, con un muro da rompere, monitor e una molla in fondo contro il muro che riporta su da ogni velocità. Chi sbaglia scende di uno strato e non muore: nessuna fossa senza fondo. Quattro tempi: presentazione (la conca con il primo loop, il primo Gabbiadrone sulla spiaggia in piano al 18% dell'Act, con la scogliera sopra), sviluppo (i tre strati insieme, mensole che crollano), svolta (altalene sopra la caletta con pozze e un Chopper, tre molle per risalire, un acceleratore per chi è rimasto in alto), chiusura (l'ultimo Gabbiadrone ai piedi della collina con un ponte sopra per chi è in alto, la lunga discesa, l'ultimo loop, una conca e un colle con una sporgenza per chi salta, una breve pausa prima del boss). Sei incontri con il Gabbiadrone nei posti pensati dal disegno (`REDESIGNED_ACTS` in `campaignBadniks.ts`: per gli Act ridisegnati da quattro a sei incontri, nessun ritocco). Segnapunti dove l'eroe passa a terra, anche sulla strada alta e nella caletta (chi sale dalla molla di un piedistallo o salta a piena velocità ne sorvola qualcuno, mai tutti quelli di un tempo). I test (`emeraldCoastAct1.test.ts`) controllano tempi, strati, fosse, tratti piani (al più 40 tile), molle prese da ferme e di corsa, anello gigante, loop, densità (per tempo almeno 45 anelli, 3 nemici e 2 monitor; nessun anello dentro il terreno), Gabbiadroni, l'attraversamento con i tre eroi passando dalla presentazione e da un segnapunti per tempo, l'uscita dalle grotte, le cadute da ogni bordo della strada alta (nessuna addosso a un Gabbiadrone). Due revisioni indipendenti hanno rimandato indietro il lavoro, corretto prima del commit: la prima per le uscite delle grotte, la molla della chiusura, la caletta, la presentazione fuori dal percorso e il terreno troppo piano; la seconda per nemici dove si atterra dalle molle e dai bordi (Newtron, Buzz Bomber, Chopper, il Gabbiadrone della caletta sotto un varco), segnapunti che chi passa non toccava, la strada alta interrotta e più lenta della caletta, un finale piatto. Una terza revisione, breve, ha trovato ancora un Newtron che colpiva chi usciva da una grotta, un Crabmeat dove si atterra saltando un buco e un segnapunti alto della svolta che si sorvolava: spostati. Con gli script del revisore la strada alta risulta più veloce della spiaggia del 24% nel primo tempo, del 14% nel secondo e del 3% nel terzo.
  **Giudizio del proprietario (10/12/2026)**: il livello è un po' migliorato, ma il level design resta molto scarso rispetto a un livello originale. Decisione: prima si lavora sull'infrastruttura (il motore, fino a renderlo perfetto o quasi), poi si torna al level design, ripartendo da questo pilota.
  **Aperto**: il level design di questo Act e degli altri (vedi sopra); nel terzo tempo le molle della caletta riportano in alto quasi tutti, e la strada alta guadagna poco; la strada alta chiede salti sui bordi, e il giocatore automatico dei test (che salta solo quando si blocca) la lascia presto: va provata giocando, a velocità piena (nel pannello del browser, con la finestra non in vista, il gioco va a 2 fotogrammi al secondo e la prova di questa versione è stata parziale); il terreno usa ancora solo pendenze a 14° e 26° e nessun gimmick della Zona.
- [ ] **Fosse di Volcano Foundry** (65 uscite dal mondo): si correggono quando si rifà la Zona 3. Riprovate dopo le correzioni della fisica (Milestone 8, punto 3): invariate, le stesse cadute e le stesse corse escono dal mondo prima e dopo; non dipendevano dalla tolleranza dell'atterraggio.
- **Rifiniture** (stelo del Pistone solido, ripetizione del tasto tenuto premuto nei menu): spostate nella Milestone 8, punti 11 e 14.
- [x] **Stalattibot e Ragnobot anche sotto le isole attraversabili** (`a270e71`; si appendono al più vicino fra soffitto e fondo dell'isola): serve per metterli nelle Zone 4 e 5, dove i soffitti solidi bassi quasi non ci sono.
- **Plugin di bioma funzionanti**: spostati nella Milestone 8, punto 13.
- Da decidere: i 4 gimmick delle Zone (Pistone, Amaca, Zattera, Anello bussola) nella campagna, probabilmente quando si rifanno i rispettivi Act.

### Principi di level design (proposta, da confermare sul livello pilota)
Si prendono principi, mai disegni: nessun livello, nemico o grafica copiati da giochi esistenti.
- **Un'idea alla volta, in quattro tempi** (lo schema descritto da Koichi Hayashida per i Mario 3D): presentarla dove sbagliare non costa, svilupparla, darle una svolta, chiudere.
- **Percorsi a strati** (i Sonic classici, level design di Hirokazu Yasuhara): la strada alta è più veloce e premia chi gioca bene; chi sbaglia cade su una strada più lenta, non muore.
- **La velocità è un premio**: tratti lanciati dopo una prova superata; mai un ostacolo invisibile in piena corsa (si vede o si annuncia in tempo).
- **Act 1 e Act 2 diversi** (come in Sonic Mania): l'Act 2 cambia o capovolge l'idea dell'Act 1, e il boss usa la meccanica della Zona.
- **Esplorazione ricompensata**: Ring, monitor e scorciatoie fuori dalla linea principale; ogni deviazione riporta in gioco.
- **Ritmo**: alternare corsa, piattaforme di precisione e pause (Starpost) senza lunghi tratti uguali.
- Riferimenti da studiare: i Sonic classici, Sonic Mania, Sonic Triple Trouble 16-bit (fan game), Celeste, Freedom Planet.

---

## Milestone 8 — Motore: infrastruttura prima del level design *(In corso — dal 10/12/2026)*

Piano approvato dal proprietario del progetto il 10/12/2026, dopo il livello pilota: prima il motore, «perfetto o quasi», poi il level design (Milestone 7). Nasce da due verifiche del codice (fisica e terreno; editor, oggetti e architettura). Riferimento per la fisica: Sonic 3 & Knuckles secondo la Sonic Physics Guide (SPG), con il drop dash di Sonic Mania; coyote time e buffer del salto (aggiunte moderne, oggi sempre attive) diventano opzioni, attive di default. Le fasi B e C cambiano la sensazione di gioco: ogni correzione si riprova con i giocatori automatici su tutti i 16 Act. Ogni punto finito si spunta qui, con il suo commit.

**A. Fondamenta**
- [x] 1. **Simulazione senza grafica** separata da `main.ts` (`3c2a050`). Il passo di gioco (fermo sui colpi, comandi bloccati, Super, eroe e acqua, Tails, caduta fuori dal mondo, oggetti, effetti degli eventi, camera) sta in `StageSim` (`web/src/game/stageSim.ts`); `main.ts` la chiama e traduce i suoi segnali in suoni, musica e schermate (cronometro, vite, Game Over e conteggio di fine Act restano al gioco). La usano il gioco (quindi anche il playtest dell'editor) e i giri di prova dei test (attraversamenti delle Zone e della campagna, Officina dei plugin, molle e cadute del pilota), che prima rifacevano un passo ridotto senza acqua, caduta fuori dal mondo e fermo sui colpi. Al posto di `Math.random` (oggetti, camera, scintille di Super) un generatore con seme (`SeededRandom`, `web/src/engine/rng.ts`): due partite con gli stessi tasti finiscono identiche, e un test controlla che il gioco non usi `Math.random` (restano grafica, audio e i nomi degli slot). Corretto un difetto che c'era già: da morti gli eventi dell'ultimo aggiornamento degli oggetti si ripetevano a ogni fotogramma (suoni doppi, e un fermo sui colpi che allungava la morte). Revisione indipendente: «va bene»; il confronto con il vecchio passo dà lo stesso stato a ogni fotogramma su 9 Act.
  **Aperto**: `main.ts` tiene ancora livello, eroe, Tails e camera accanto alla simulazione (oggi allineati a ogni inizio Act); l'attraversamento automatico dall'editor è il punto 9.
- [x] **Lavoro più snello** (`d408dda`; deciso con il proprietario l'11/12/2026, dopo aver misurato i costi: la suite gira in 22 secondi, ogni revisione indipendente costava circa 200.000 token). Revisione indipendente solo per i punti a rischio alto, limitata al diff, con un rapporto breve e un solo giro (regola in [AGENTS.md](AGENTS.md)). Kit dei test (`web/tests/kit.ts`): tasti, stato di partenza, passo di gioco e un solo giocatore automatico al posto delle copie in 12 file (274 righe tolte, 96 aggiunte più le 168 del kit). Il giocatore automatico ora smette di saltare un monitor che non riesce a superare e passa agli altri tentativi; il test delle Zone 4–8 non salta i monitor, come il suo bot di prima (Knuckles risale certe conche solo con le scarpe veloci del monitor).
- [x] 2. **Test numerici della SPG**, una tabella per regola, e prove di caduta a tappeto su tutti gli Act (`bf5bb93`; confronto con il testo della SPG in `9ea6e4c`). `web/tests/spg.test.ts`: 90 righe in 11 tabelle (corsa, pendenze, scivolamento, atterraggio, aria, salto, spindash, acqua, Super e scarpe, abilità, corpo); ogni riga fa girare l'eroe vero su un terreno costruito apposta. 28 righe sono differenze ancora aperte, segnate con il punto che le correggerà: il test controlla che ci siano ancora, e quando un punto ne corregge una chiede di togliere il segno. Il sito della SPG blocca le letture automatiche: le pagine «Slope Physics» e «Special Abilities» le ha incollate il proprietario, e il confronto ha corretto una riga scritta a memoria (45° è ancora nella fascia di pendenza dell'atterraggio, non in quella ripida) e aggiunto la tabella delle abilità; resta da riscontrare solo se l'attrito di rotolata agisce già nel fotogramma del rilascio dello spindash. Attenzione: nella SPG i valori esadecimali tra parentesi sono nel verso opposto ai byte del motore (esadecimale = 256 − byte). `web/tests/drops.test.ts`: 44.577 cadute (a piedi e in palla; dritto, verso destra e verso sinistra) sui 16 Act, in 1,5 secondi. Ogni caduta dritta atterra sul primo pavimento sotto i piedi (±2 px), nessuna finisce dentro il terreno o attraverso un pavimento; si esce dal mondo solo nelle fosse senza fondo di Volcano Foundry, che sono fosse vere (le «uscite dal mondo» annotate alla Milestone 7 non dipendono dalla collisione).
  **Trovato e assegnato**: al punto 3 il salto che parte dopo la pendenza invece che prima (su 45° da fermi sbaglia di 0,0625) e l'eroe fermo in aria dentro un muro che attraversa il pavimento (succede partendo 1 px dentro); al punto 3 anche il blocco dei comandi, che deve scendere solo a terra; al punto 4 la decelerazione e l'accelerazione in aria di Super Sonic (0,5 e 0,1875 invece di 1 e 0,375), il drop dash (velocità/4 + 8 fino a 12, all'indietro velocità/2 + 8 se in pendenza), l'Insta-Shield (14 fotogrammi, non 8), il volo di Tails (velocità verticale invariata all'inizio, gravità 0,03125, premendo gravità −0,125 finché la salita supera 1) e la planata di Knuckles (accelerazione 0,015625, massima 24); al punto 5 la cima dei loop, dove si atterra con l'angolo del soffitto (in palla anche 10 px dentro), in tutti gli Act.

**B. Fisica**
- [x] 3. **Correzioni del nucleo** (`404354c`). Passo a terra nell'ordine della SPG: il salto prima del fattore di pendenza (su 45° da fermi xsp e ysp ora tornano), niente fattore di pendenza in modalità soffitto, e da fermi solo se vale almeno 13/256 (su 22,5° si resta fermi). Blocco dei comandi: mentre è attivo l'attrito agisce se non si tiene una direzione, e scende solo a terra; per questo lo mettono solo le molle orizzontali (quello di una molla diagonale sarebbe rimasto fino all'atterraggio). Scivolamento e distacco come in Sonic 3: sotto 2,5 di velocità, da 35° a 326° comandi bloccati per 30 fotogrammi e spinta di 0,5 verso valle, da 69° a 293° ci si stacca; con destra tenuta non si risale più una pendenza di 45° a dente di sega. Atterraggio: fasce in byte (piana fino a 22,5°, di pendenza fino a 45° compreso, ripida oltre); muovendosi soprattutto in basso si atterra solo se il pavimento è entro ysp + 8 px sopra i piedi, di lato entro due tile (prima fino a 64 px); se il piede più in alto tocca un fianco conta l'altro piede (senza, nelle fessure più strette dell'eroe si passava sotto il pavimento). Muri in aria: muovendosi soprattutto in verticale, anche da fermi, i sensori guardano tutti e due i lati, e un contatto ferma la velocità orizzontale. Sensori di spinta a terra ruotati con la modalità, dal piano fino alla parete verticale (sulla parete guardano in alto o in basso). Corretto un difetto del sensore che c'era già: arretrando dalla tile piena leggeva la sagoma della tile accanto invece del pieno che tocca il bordo comune, e in una fessura stretta spingeva l'eroe di 64–70 px (`runFrom*` in `tiles.ts`). Test: chiuse le 11 righe aperte del punto 3 in `spg.test.ts` e la prova dei muri in aria, più una riga sul dente di sega e tre prove dei sensori di spinta su una parete; `drops.test.ts` aggiunge 9.144 corse a tappeto (a piedi a 4 e 8, in palla a 8, verso destra e verso sinistra), che senza la regola dell'altro piede trovano l'eroe dentro il terreno in 15 Act su 16, e le cadute con un fianco 1–2 px dentro un muro. Riprovato su tutti i 16 Act: le prove di attraversamento della suite passano; con il giocatore automatico comune (`runBot`, che dopo 8 tentativi salta in avanti) i blocchi crescono a Glacier Act 1 (da 2 a 13), Neon Act 1 (da 1 a 14), Fortress Act 2 (da 4 a 10), Volcano Foundry Act 1 (da 8 a 19) e Mirage Desert Act 1 (da 0 a 3); Sonic e Tails hanno bisogno di un salto in avanti a Glacier Act 1, Neon Act 1 e Fortress Act 2; a Emerald Coast Act 2 Sonic ci mette il 59% in più (una lunga salita di 27° fatta da fermo, a piccoli passi). È l'effetto voluto: loop e pendenze ripide si salgono solo con velocità, mentre prima si risaliva piano a dente di sega. Giocato nel browser (Emerald Coast Act 1 fino a dopo il primo loop: entrando piano nel loop si torna indietro, con lo spindash si passa). Revisione indipendente: «va bene», nessun difetto grave. Ha notato che una molla laterale o il lancio orizzontale del cerchio presi in aria ora bloccano i comandi per 16 fotogrammi dopo l'atterraggio (come nell'originale, dove il blocco scende solo a terra); che i loop di tutti gli Act, provati da 3 a 12 di velocità, si completano più spesso (da 462 a 528 passaggi), perché sul soffitto non c'è più il fattore di pendenza; che arretrando dalla tile piena le letture cambiano solo in una colonna per loop e in due piattaforme attraversabili poggiate su una tile piena (Mirage Desert e Verdant Jungle), dove ora conta la tile piena.
  **Aperto**: la faccia esterna dei loop porta l'angolo di quella interna, e cadendoci accanto l'eroe resta appeso alla spalla, come già prima (test segnato «aperto» in `drops.test.ts`, punto 5); la trappola della strada bassa di Mirage Desert Act 1 e i tratti in cui si arriva lenti a un loop o a una lunga salita (Glacier Act 1 a 2150 e Neon Act 1 a 2600, dove si rimbalza sulla cima esterna del loop; Fortress Act 2 al loop di 2464; Emerald Coast Act 2 a 6650), da rivedere con il level design (Milestone 7); la tolleranza dell'atterraggio di lato, la regola dell'altro piede e gli angoli in cui lavorano i sensori di spinta vengono dal codice originale ricordato, non dalle pagine della SPG incollate: da riscontrare con la pagina «Slope Collision».
- [ ] 4. **Valori per personaggio e per stato**: altezza di Tails, decelerazione e uscita dall'acqua, Super, formula dello spindash, drop dash come in Mania, Insta-Shield, volo di Tails e planata di Knuckles (valori nella tabella delle abilità); coyote time e buffer del salto come opzioni.

**C. Terreno**
- [ ] 5. **Modello degli angoli**: angolo «segnalato» per i blocchi pieni, scatto all'angolo cardinale, tile capovolti in orizzontale e in verticale. Oggi muri e soffitti fatti di tile non si percorrono (solo i loop), e le pendenze sotto un soffitto valgono come soffitti piani.
- [ ] 6. **Tile con maschere proprie** nel formato dei livelli; generatori di curve di raggio qualsiasi, quarter pipe, half-pipe, rampe di lancio e loop di più misure; strati A/B e cambi di strato posabili a mano.
- [ ] 7. **Libreria di blocchi riusabili** (gruppi di tile salvati e riposati).

**D. Campagna come dati, editor per progettare**
- [ ] 8. **Campagna in file JSON** caricati da `stages.ts`; l'editor, in sviluppo, salva un Act della campagna. Il formato salva anche `phase` e `cloakAlpha` dei nemici; larghezza e altezza libere (oggi da 120 a 400 tile; il pilota ne ha 886); id dei tile corretti in [docs/SONIC_LEVEL_JSON.md](docs/SONIC_LEVEL_JSON.md).
- [ ] 9. **Editor**: strumenti descritti in una tabella (oggi tre `switch`), zoom, strumenti per pendenze (anche 14°) e curve, playtest dal cursore o da un segnapunti, traiettorie di salto disegnate, attraversamento automatico con la strada percorsa disegnata.

**E. Oggetti**
- [ ] 10. **Registro unico degli oggetti** (oggi un oggetto nuovo tocca circa 10 file) e Plugin API estesa: solidi a scatola, collegamenti fra oggetti (interruttore → porta), livello di disegno davanti o dietro l'eroe, funzione chiamata alla rinascita, più suoni.
- [ ] 11. **Gimmick nuovi**: molle in 8 direzioni e solide, piattaforme su un percorso, tubi con un percorso, cavatappi, interruttori e porte, correnti d'acqua; stelo del Pistone solido.

**F. Camera, grafica, rifiniture**
- [ ] 12. **Camera**: confini per zona, distanze dello sguardo in alto e in basso, disegno interpolato sugli schermi oltre 60 Hz.
- [ ] 13. **Renderer**: menu separati dal mondo; stile dei biomi descritto da dati, così i plugin di bioma funzionano (scelta nell'editor, salvataggio, stile e musica); musiche con introduzione e punto di ripartenza del loop.
- [ ] 14. **Rifiniture**: ripetizione del tasto tenuto premuto nei menu.
