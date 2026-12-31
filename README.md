# Sonic 3 & Knuckles — 1:1 SPG Engine (Web / TypeScript)

Un motore platformer 2D ad alta velocità ispirato fedelmente a **Sonic 3 & Knuckles** e **Sonic Mania**, costruito in **TypeScript + HTML5 Canvas (`424×240` widescreen Sega Mega Drive nativo) + Vite**, completo di **Level Editor visuale**, **Special Stage pseudo-3D (7 temi Smeraldo)**, **Pinball Bonus Stage con Pad-Flipper attivi**, **campagna di 8 Zone (16 Act lunghi 520–932 tile in file JSON) con salvataggio persistente e finale**, **16 Boss multi-fase (Fase 2 su tutti gli Act 2) + Boss Rush cronometrata**, **Super Sonic volante in 8 direzioni**, **meteo atmosferico per bioma**, **colonna sonora 16-bit**, **Plugin API modulare** con **8 Badnik, 5 gimmick di Zona e 7 gimmick di serie originali**, **gioco anche offline**, **tasti rimappabili e opzione per ridurre lampi e scossoni**, **deploy GitHub Pages / VPS** e **1520 test automatizzati**.

---

## Screenshot

| Title Screen (Busti 16-bit Animati) | Menu a pagine (Avventura, Livelli, Sfide, Editor, Opzioni) |
| :---: | :---: |
| ![Title Screen](docs/screenshots/01_title_screen.png) | ![Menu](docs/screenshots/02_menu.png) |

| Emerald Coast Zone (Sonic & Tails) | Super Sonic Flight — Neon Metropolis |
| :---: | :---: |
| ![Emerald Coast](docs/screenshots/03_emerald_coast.png) | ![Super Sonic Flight](docs/screenshots/04_super_sonic_flight.png) |

| Boss Finale — Eggmobile Omega | Special Stage ("Emerald Rush") |
| :---: | :---: |
| ![Eggmobile Omega](docs/screenshots/05_boss_omega.png) | ![Special Stage](docs/screenshots/06_special_stage.png) |

---

## Avvio Rapido

Requisiti: **Node.js 26** o più recente (la versione usata è in `.nvmrc`, la stessa della CI) e **npm**.

```bash
cd web
npm install
npm run dev
```

Apri `http://localhost:5173/` nel browser. La mappa intera di un Act è in `http://localhost:5173/map.html` (sul sito: `map.html` accanto al gioco).

### Test e Build di Produzione

```bash
cd web
npm test        # Esegue la suite completa Vitest (1520 test: fisica SPG con tabelle numeriche, prove di caduta e di corsa su tutti gli Act, tile custom e generatori di curve/rampe/loop/strati A-B, libreria di blocchi riusabili, campagna in JSON e salvataggio dev, passo di gioco senza grafica, Super Flight, Boss, Special/Bonus, Editor, Zone 1-8, Plugin API e plugin delle Zone, livelli di prova e nuovo pilota, texture delle Zone, Sound Check, offline, accessibilità, divisione del codice, validazione livelli condivisi, asset pubblicati)
npm run build   # Verifica TypeScript (tsc, anche di web/scripts) + bundle Vite statico in web/dist/ (senza gli asset non usati: vedi web/src/build/unpublishedAssets.ts) + service worker per giocare offline
```

### Deploy su VPS Linux (Nginx / Caddy — 100% Statico)

In produzione il gioco è un bundle statico in `web/dist/` (non serve nessun processo Node.js sempre acceso in background).

```bash
git clone https://github.com/DikeInside/Sonic-spg-Engine.git /var/www/sonic-spg-engine
cd /var/www/sonic-spg-engine
chmod +x scripts/deploy-vps.sh
./scripts/deploy-vps.sh
```

Lo script esegue automaticamente `git pull` → `npm ci` → `npm test` → `npm run build`. Poi basta puntare Nginx o Caddy su `/var/www/sonic-spg-engine/web/dist`:

```nginx
server {
    listen 80;
    server_name sonic.tuodominio.it;
    root /var/www/sonic-spg-engine/web/dist;
    index index.html;
    location / { try_files $uri $uri/ /index.html; }
}
```

Per aggiornare in futuro dalla VPS basta rilanciare `./scripts/deploy-vps.sh`. Guida completa (Nginx con gzip/cache, Caddy HTTPS automatico e installazione su sottopercorso `/sonic/`) in [`docs/DEPLOY_VPS.md`](docs/DEPLOY_VPS.md).

### Altre Risorse & Deploy GitHub Pages
- **GitHub Pages**: workflow automatico in [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) (abilita **Settings → Pages → Source: GitHub Actions**).
- **Specifica `SonicLevelJSON` v1**: riferimento completo formato livelli e `#level=` share link in [`docs/SONIC_LEVEL_JSON.md`](docs/SONIC_LEVEL_JSON.md).
- **Plugin**: come si scrivono nemici e gimmick, l'elenco di quelli di serie e i limiti dei plugin di bioma, in [`docs/PLUGINS.md`](docs/PLUGINS.md).
- **Riferimenti di level design**: tre primi Act dei Sonic classici misurati come i nostri (altezza, strade sovrapposte, anelli, monitor, nemici), con gli obiettivi per il livello pilota, in [`docs/RIFERIMENTI_LEVEL_DESIGN.md`](docs/RIFERIMENTI_LEVEL_DESIGN.md).
- **Roadmap Milestone**: stato completo e prossimi passi in [`ROADMAP.md`](ROADMAP.md).
- **Per chi lavora al progetto** (anche agenti AI): comandi, regole e da dove partire in [`AGENTS.md`](AGENTS.md).

---

## Caratteristiche Principali

### Motore Fisico 1:1 Sonic Physics Guide (SPG)
- **Simulation step fisso a 60 Hz** (`FIXED_DT = 1/60`) completamente deterministico: il passo di gioco (eroe, Tails, oggetti, camera) sta in `StageSim` (`web/src/game/stageSim.ts`), senza grafica né suono, e lo usano sia il gioco sia i test; i numeri casuali hanno un seme (`SeededRandom`), così una partita con gli stessi tasti si rifà identica.
- **4 modalità di collisione** (`FLOOR`, `RIGHT_WALL`, `CEILING`, `LEFT_WALL`) con sensori a height-map 16×16 e angoli a 256 step (`0..255`).
- **Giri della morte 360° dual-plane (Layer A / B)** con plane switcher anti-overlap e archi in primo piano.
- **Mosse classiche & Mania**:
  - **Spindash** (`Giù + Salto` ripetuto)
  - **Sonic Mania Drop Dash** (tieni `Salto` in aria e atterra)
  - **Sonic CD / Mania Super Peel-Out** (`Su + Salto` da fermo per 30 frame → scatto in piedi a `12.0 px/f`, `14.0` da Super Sonic)
  - **Insta-Shield** e **3 Scudi Elementali** (Flame Dash, Bubble Bounce + respirazione infinita sott'acqua, Lightning Double-Jump + magnete Ring)
- **Fisica subacquea autentica**: gravità/accelerazione dimezzate, Air Bubblers con bolle respirabili e animazione ufficiale di respiro (`30` frame), countdown bolle `5..1`, musica d'annegamento progressiva negli ultimi 10 secondi e animazione d'annegamento.
- **Water Skimming stile Hydrocity**: a velocità orizzontale ≥ `7.5 px/f` si corre sul pelo dell'acqua aperta (non sulla pietra asciutta), con scia animata `spr_water_trail` e SFX dedicato; sotto i `7.0 px/f` si affonda.

### Personaggi Giocabili & Super Sonic
- **Sonic & Tails (Duo)**: sidekick AI con input ritardato + recupero in volo + **Co-op Flight Carry** (premi `Su + Salto` in aria per farti portare in volo da Tails per 8 secondi con sprite ufficiali `spr_tails_fly_carry`, `spr_tails_tail_fly` e `spr_sonic_grab`; `Giù + Salto` per sganciarti).
- **Sonic (Solo)**: Drop Dash, Super Peel-Out, Insta-Shield, Scudi Elementali.
- **Tails**: più basso degli altri (raggio 15 in piedi). Volo elicottero da 8 secondi come in Sonic 3 (gravità leggera, ogni pressione del salto spinge in alto finché la salita non supera 1), poi la stanchezza; elica offensiva contro i Badnik.
- **Knuckles**: Planata orizzontale (da 4 fino a 24, virata a mezzo giro che conserva la velocità), scivolata in atterraggio tenendo il tasto, arrampicata e wall-kick sui muri, sfondamento passivo dei muri rompibili.
- **Super Sonic** (solo con Sonic o con il Duo Sonic & Tails): raccogli almeno **3 Chaos Emerald** negli Special Stage e **≥ 50 Ring**, poi salta e premi di nuovo `Salto` in aria per trasformarti con palette-swap CRAM dorato autentico. Premi di nuovo **`Salto` in aria** per il **volo libero in 8 direzioni** (`Salto` = Super Dash, `Giù + Salto` = esci dal volo / Drop Dash). La trasformazione consuma **1 Ring al secondo** e termina a 0 Ring. Per provarlo subito usa **`SUPER TEST`** nel Level Select.

### Zone, Livelli e Boss (con Telecamera Bloccata 1:1)
Tutti i livelli sono progettati su **3 percorsi verticali** (Alto / Medio / Basso) con loop 360°, ponti di tronchi a fisica cedevole, piattaforme crollanti, piattaforme a pendolo, S-Tube, Dash Pad 16-bit, Pinball Bumper, Blocchi Spingibili, Badnik e **massimo 1 Giant Ring segreto per livello**:
1. **Emerald Coast Zone — Act 1** *(Mattina)*: il livello pilota della Milestone 7, «il vento di mare» (932 tile). Tre strade vicine: la scogliera, 7 tile sopra la spiaggia; la spiaggia, la strada principale, che passa in galleria sotto la roccia; il mare, 3 tile sotto, con il fondale, le bolle d'aria e la corrente. Le unisce il gimmick della Zona, l'aquilone: otto, che portano in alto, attraverso la cala e giù tra i faraglioni. La roccia non è mai sospesa nel vuoto (sotto ci sono pareti di fondo, pilastri o il mare), ponti di assi e mensole crollano solo sopra la spiaggia o il mare, i pesci saltano solo sotto il ponte di tronchi e il pontile (mai sotto le assi che crollano), le cascate scendono dalla roccia al mare. Quattro tempi: presentazione (la discesa al primo loop, la laguna con il ponte di tronchi, il primo Gabbiadrone sulla spiaggia aperta, il primo aquilone, il trampolino), sviluppo (la seconda scogliera, la valle, la mensola con il loop grande, la cala con l'anello gigante per chi si lascia dall'aquilone al punto più alto), svolta (i faraglioni, il fondale con la corrente, la scogliera alta con il cavatappi), chiusura (il promontorio dove le strade si riuniscono, la lunga discesa, l'ultimo loop, il faro con l'ultimo aquilone o i gradini che crollano). Tre segnapunti: nella valle, dove scogliera e spiaggia si riuniscono prima dei faraglioni, in cima al faro. La strada alta è più veloce della spiaggia; chi cade finisce sulla strada di sotto, mai in una fossa. 3 loop 360° (raggio 8 e 12), sei incontri con il Gabbiadrone → Boss multi-fase **EGGMOBILE WRECKER** (6 HP, palla demolitrice a catena + Fase 2 infuriata a ≤ 50% HP) in cima al faro → il cartello cade dal cielo: chi lo colpisce in volo lo fa saltare di nuovo, verso il lato opposto (100 punti per colpo, fino a 10), e l'Act finisce quando tocca terra. Lo stesso dopo il boss dell'Act 1 di ogni Zona.
2. **Emerald Coast Zone — Act 2** *(Tramonto + Laguna Subacquea)*: percorso aereo al tramonto, ponti sul canyon, laguna sommersa con Air Bubbler → Boss **GIGANORBI MK.II** (8 HP) → Animal Capsule: si preme il pulsante, la capsula trema, si spacca in pezzi che volano via e gli animali saltano fuori a ondate.
3. **Hydro Ruins Zone — Act 1** *(Zone 2 — Tempio di Giada Sommerso)*: muratura di giada scolpita con cornice dorata, colonne totem, parallax stellato con torri neon e lago riflettente, acquedotto superiore e cisterna sommersa → Boss **EGGMOBILE HYDRO-MK.II** (8 HP, catena 5 maglie) → Animal Capsule.
4. **Hydro Ruins Zone — Act 2** *(Acquedotto allagato & Santuario di Poseidon)*: livello d'acqua aperto su tutto l'Act, 2 vasche di Water Skimming, ascensore di Bumper, balconate con Sol e Newtron, ponte del tempio con Masher, cripta segreta dietro un Blocco Spingibile, cisterna sommersa, S-Tube e 2 loop 360° in pietra → Boss **EGGMOBILE POSEIDON** (8 HP: raggio laser verticale con mira segnalata + onde d'urto di fuoco radenti al suolo, Fase 2 più veloce a ≤ 50% HP) → Animal Capsule.
5. **Volcano Foundry Zone — Act 1** *(Zone 3 — Acciaieria dentro un vulcano attivo)*: piastre d'acciaio con strisce di pericolo su basalto e venature di magma, parallax di vulcani e skyline industriale con braci, ciminiere fumanti e colate di lava. **Lava solida** sotto ogni fossa, **nastri trasportatori** (a favore e contro, scala di nastri sul grande lago di magma, tapis roulant booster), **getti di fiamma** a ritmo sfalsato, piattaforme mobili, pendolo, 2 loop 360° e rotta alta con Giant Ring → Boss **EGGMOBILE INFERNO** (8 HP: bombe di magma che si spaccano in 2 palle di fuoco + lanciafiamme radente da saltare o da superare rotolando, Fase 2 più rapida a ≤ 50% HP) → Animal Capsule.
6. **Volcano Foundry Zone — Act 2** *(Il cuore della fornace)*: caverna di magma con soffitto di stalattiti, ponte a nastro sulla prima fossa, corridoio di getti di fiamma, loop 360°, fossa di piattaforme d'acciaio mobili con passerella alta, poi il tunnel che porta al **pozzo di fuga "LA LAVA SALE!"**: la terra trema e la lava risale il pozzo mentre si scala una scala di 7 sporgenze fino all'altopiano d'uscita (getti di fiamma, molla segreta verso il Giant Ring, tapis roulant), quindi una lunga discesa veloce con il secondo loop → Boss finale **EGGMOBILE VULCAN** (8 HP: maglio a pressa che segnala il punto d'impatto, schiaccia chi sta sotto e lancia 2 onde d'urto di fuoco radenti; resta incastrato a terra qualche istante ed è lì che si colpisce lo scafo; in Fase 2 a ≤ 50% HP colpi più rapidi e 2 massi che si staccano dal soffitto) → Animal Capsule.
7. **Frost Glacier Zone — Act 1 e 2** *(Zona 4 — ghiaccio)*: **lastre di ghiaccio** su cui si scivola e si frena a fatica, una scalinata di gradini ghiacciati e una pista nella valle del percorso basso → Boss **EGGMOBILE FROST** (8 HP: ghiaccioli con punto d'impatto segnalato, 3 alla volta in Fase 2) e **EGGMOBILE BLIZZARD** (8 HP: palle di neve giganti che rotolano e picchiata radente).
8. **Verdant Jungle Zone — Act 1 e 2** *(Zona 5 — giungla)*: **liane oscillanti** sopra i burroni: si afferrano in volo e si salta via con lo slancio; chi cade finisce nella valle e risale → Boss **EGGMOBILE THORN** (8 HP: baccelli che esplodono in spine) e **EGGMOBILE MANTIS** (10 HP: cariche a falce radenti da saltare, doppia carica in Fase 2).
9. **Mirage Desert Zone — Act 1 e 2** *(Zona 6 — deserto)*: **sabbie mobili**: chi sta fermo affonda e viene inghiottito, chi cammina resta a galla, il salto è indebolito → Boss **EGGMOBILE DRILL** (8 HP: scava sotto la sabbia, insegue il giocatore ed erutta; immune quando è sepolto) e **EGGMOBILE PHARAOH** (10 HP: scarabei a ricerca, geyser di sabbia; in Fase 2 una tempesta spinge il giocatore).
10. **Neon Metropolis Zone — Act 1 e 2** *(Zona 7 — città al neon)*: **piattaforme neon a tempo** (accese, poi lampeggiano, poi si spengono) su un ponte sospeso e una torre → Boss **EGGMOBILE DISCO** (8 HP: ventaglio di raggi neon) e **EGGMOBILE PINBALL** (10 HP: rimbalza per l'arena e si scaglia sul giocatore).
11. **Orbital Fortress Zone — Act 1 e 2** *(Zona 8 — fortezza in orbita)*: **campi anti-gravità** per superare muri alti e fosse lunghe, e **sale delle barriere laser** da attraversare a tempo (lo Scudo Fuoco non protegge) → Boss **EGGMOBILE GUARDIAN** (10 HP: raffiche di plasma e mine) e il boss finale **EGGMOBILE OMEGA** (12 HP: laser verticali, 2 in Fase 2, missili a ricerca e schianto a terra), un telaio da guerra attorno alla navicella: arco corazzato a punte, gondole dei motori, mascella con l'occhio del reattore che si carica prima del laser e, in Fase 2, ali a lame con il bordo acceso → Animal Capsule → **Finale**.

Ogni Act delle Zone 4–8 ha i 3 percorsi (Alto, Medio, Basso), 2 loop 360°, 3 Starpost e un solo Giant Ring sul percorso alto.

**Terreno disegnato in codice** (Zone 3–8): ogni bioma ha la sua muratura, con 5 tipi di blocco (lastre, cristalli e ghiaccio a strati; rilievi, spirali e rosoni incisi; cartigli con 4 geroglifici, fregi e pilastri) o pannelli (diamanti e condotti al neon; griglie, portelli, spie e piastre lunghe nella fortezza). Il piano di ogni muratura segue regole precise: giunti sfalsati, nessun blocco a contatto con uno uguale, file a due di distanza mai copie l'una dell'altra, motivi mai uno sopra l'altro fra file a due di distanza (in file vicine al massimo una volta), nessuna fila di giunti quasi allineati che attraversa tutte e quattro le file. Il seme delle tre murature si sceglie con `web/scripts/pick-masonry-seeds.ts`. Nella Zona 3 le piastre d'acciaio non si toccano e le crepe di magma cambiano lunghezza e pendenza; lo sfondo della Zona 8 ha una nebulosa a dithering.

**Campagna continua**: dopo il conteggio di fine Act, il passaggio Act 1 → Act 2 di ogni Zona avviene senza dissolvenza al nero (stile *Sonic 3 & Knuckles / Mania*): Ring e Scudo si conservano e la Title Card appare in sovrimpressione sul gioco già in corsa. Alla fine dell'Act 2 si passa con una dissolvenza alla Zona successiva; completato Orbital Fortress Act 2 parte la **schermata finale**, con variante dedicata (musica degli Smeraldi) se si possiedono tutti e **7 i Chaos Emerald**.

Durante ogni boss la telecamera scivola dolcemente e si **blocca esattamente su 1 schermata (`424×240`)**, allineando i limiti fisici dell'arena ai bordi dello schermo come nei giochi originali Mega Drive.

### Badnik
- **Classici**: MotoBug, Crabmeat, Buzz Bomber, Chopper.
- **Nuovi**: **Coconuts** (scimmia sulle palme che lancia noci paraboliche), **Newtron** (camaleonte mimetico che si materializza e spara), **Sol** (sfera con 4 palle di fuoco orbitanti), **Masher** (piranha che salta fuori dall'acqua).
- **Delle Zone** (originali, scritti solo con la Plugin API, uno per bioma): **Gabbiadrone** (pattuglia in volo, avvisa e si tuffa), **Sentinella runica** (si sveglia e sputa glifi dritti o ad arco), **Rotolascorie** (rotola nella sua zona, corazzato quando è rovente), **Stalattibot** (cristallo appeso che trema, cade e si frantuma), **Ragnobot** (scende sul filo, poi resta stordito: è lì che si colpisce), **Squalo delle dune** (pinna sotto la sabbia, salta fuori da vicino), **Strobodrone** (carica e spara un laser all'altezza dell'eroe), **Gravimina** (mina al guinzaglio con punte a tempo). Ognuno segnala l'attacco, lascia un momento chiaro per colpirlo e ha tre parametri nell'Inspector. Nella campagna il Badnik della Zona compare da una a tre volte in quasi ogni Act ([`campaignBadniks.ts`](web/src/game/campaignBadniks.ts)); gli Act ridisegnati (per ora Emerald Coast Act 1) hanno i posti pensati nel disegno, da quattro a sei incontri senza ritocchi: il primo incontro della Zona lo presenta, con i parametri più dolci, in un tratto dove si arriva a terra e piano, di solito nell'Act 1; Neon Metropolis e Orbital Fortress non hanno un posto giusto nell'Act 1 e lo presentano nell'Act 2. L'Act 2 usa la variante più difficile. Attorno all'incontro non c'è niente che fermi o lanci l'eroe (monitor, molle, acceleratori, anelli giganti, altri nemici): per liberare i posti alcuni Act hanno piccoli ritocchi, al più due oggetti per incontro (tre per la presentazione) spostati di poco o tolti, e nessun oggetto spostato scavalca un segnapunti. Un giocatore automatico controlla che ogni Act si attraversi fino al boss come nel livello originale: nessun blocco o salto avanti nuovo, nessun tratto di 400 px più lento di 1,5 s; da vulnerabile, che nessun ritocco lo porti contro un nemico che non vede (lanciandolo o facendolo atterrare addosso). Nelle Zone 4 e 5 alcuni sono appesi a piccole mensole attraversabili, abbastanza basse da restare nell'inquadratura.

### Gimmick Pinball
- **Pinball Bumper** con rimbalzo radiale `7.0 px/f` e SFX dedicato.
- **Blocchi Spingibili** con gravità (variante pietra per Hydro Ruins), usati per segreti e passaggi.

### Gimmick Volcano Foundry (Zona 3)
- **Lava**: superficie solida che brucia. Con Ring si perde tutto e si viene sbalzati fuori (`-7.5 px/f`); senza Ring si muore. **Scudo Fuoco**, Invincibilità e Super Sonic ci camminano sopra; Tails CPU non si brucia e torna in volo dal leader.
- **Nastri trasportatori**: piattaforme solide dall'alto che trascinano chi ci sta sopra (verso e velocità configurabili).
- **Getti di fiamma**: ciclo riposo → fumo di avviso → colonna di fuoco, con periodo, durata, altezza e sfasamento configurabili. Lo Scudo Fuoco rende immuni.
- **Lava che sale** (Act 2): superata la linea d'innesco lo schermo trema, compare l'avviso **"! LA LAVA SALE !"** e il livello della lava risale fino a un tetto prestabilito; raggiunta l'uscita la lava ridiscende. Ripartendo da uno Starpost il pozzo torna al livello di riposo. Con lo Scudo Fuoco si cavalca la lava che sale. Linea d'innesco, uscita, tetto e velocità sono salvati nel file del livello.

### Gimmick delle Zone 4–8
- **Ghiaccio** (Zona 4): accelerazione dimezzata, attrito e frenata molto ridotti finché i piedi sono sulla lastra. Larghezza regolabile.
- **Liana** (Zona 5): oscilla attorno al perno; si afferra in volo, porta l'eroe con sé e si lascia con un salto che conserva lo slancio. Lunghezza, ampiezza e velocità regolabili.
- **Sabbie mobili** (Zona 6): superficie che cede sotto chi sta fermo (morte a 40 px di profondità); camminando si resta a 6 px e si risale sulla riva; velocità massima 2.4 e salto ridotto. Invincibilità e Super Sonic affondano al massimo di 8 px. Larghezza regolabile.
- **Piattaforma neon** (Zona 7): solida mentre è accesa e mentre lampeggia, si attraversa quando è spenta. Larghezza, ciclo, durata e sfasamento regolabili.
- **Campo anti-gravità** (Zona 8): colonna a tutta altezza in cui la gravità è ridotta (30–90%). Larghezza e gravità regolabili.
- **Barriera laser** (Zona 8): ha il ritmo dei getti di fiamma ma lo Scudo Fuoco non protegge. Nell'Inspector si passa da fiamma a laser.

### Gimmick plugin delle Zone
Originali, scritti solo con la Plugin API:
- **Pistone** (Foundry): botola a strisce a filo del pavimento; ci si sale, sibila e solleva chi ci sta sopra, si ferma sotto i soffitti.
- **Amaca** (Jungle): ogni rimbalzo di fila va più in alto, e la serie continua da un'amaca all'altra; la rete riporta al centro.
- **Zattera** (Desert): barca che galleggia e parte quando ci si sale, si ferma ai muri (anche all'altezza della testa) e torna indietro vuota.
- **Anello bussola** (Neon): lancia dove punta la freccia; con «Giro» (negativo: in senso orario) la freccia ruota a scatti di 45° e lampeggia prima di ogni scatto.
- **Aquilone** (Emerald): si prende la maniglia di corsa e si vola lungo una rotta disegnata nell'Inspector; con Salto ci si lascia con una spinta in su, poi l'aquilone torna da solo al palo.

### Gimmick di serie
Per ogni Zona, nella scheda GIMMICK dell'editor ([docs/PLUGINS.md](docs/PLUGINS.md)): **molla in 8 direzioni** solida, **piattaforma su un percorso**, **tubo** con un percorso (porta l'eroe in palla anche dentro il terreno), **cavatappi** per chi corre veloce, **interruttore** e **porta** collegati da un canale (nell'editor una linea gialla li unisce), **corrente** che trascina o solleva.

**Baia degli Aquiloni** è un livello originale di 576×64 tile ambientato al tramonto. Apri **EDITOR → APRI L’EDITOR** e scegli **TEMPLATE → LIVELLI DI PROVA → BAIA DEGLI AQUILONI (PROVA)**. Premi **F5** o **PLAYTEST** per partire e **F2** per tornare alla modifica. Il template apre una copia. **SALVA** la registra in uno slot nuovo. La vela bicolore si può posare con lo strumento **Decoro** nel bioma Emerald.

Per giocare direttamente scegli **SCEGLI LIVELLO → LIVELLI DI PROVA → BAIA DEGLI AQUILONI**. Corri verso la prima maniglia e lasciati portare fino al molo. Al giro successivo premi salto quando attraversi il rombo di anelli per raggiungere il tetto. Più avanti lo stesso gesto porta a un secondo aquilone in quota. Per passare sotto i moli salta prima della maniglia. [Apri la mappa della baia](https://dikeinside.github.io/Sonic-spg-Engine/map.html?act=demo:kite-bay).

Il livello di prova **Officina dei plugin** (menu → SCEGLI LIVELLO → LIVELLI DI PROVA, o TEMPLATE nell'editor; fuori dalla campagna) presenta i nuovi nemici e gimmick una cosa alla volta, prima in un punto sicuro e poi con una variante.

### Pinball Bonus Stage
- Toccando uno **Starpost con ≥ 50 Ring** appare per alcuni secondi il cerchio di stelle, in alto, all'altezza di un salto pieno fatto accanto al palo: chi passa correndo non ci entra per caso. Entrandoci si accede alla **camera bonus a Bumper** (una volta per Starpost) per guadagnare Ring e Scudi Elementali.
- **Pad-Flipper attivi**: premi **`Salto`** al rimbalzo su un Floor Pad per un **Super-Launch** potenziato che **non danneggia** il pad!
- **Bumper Combo**: ogni 3 colpi consecutivi sui bumper regala **+1 Ring**; rompere capsule scudo extra regala **+8 Ring**; svuotare l'intera stanza assegna un **Perfect Bonus (+15 Ring)**.

### Special Stage ("Emerald Rush")
- Accessibile entrando nel **Giant Ring** nascosto di un livello (o dal menu SFIDE).
- Corsa pseudo-3D su pista a scacchi **curva** con **7 palette uniche** (una per ogni Chaos Emerald), **sprite di schiena dedicati** (`spr_*_back`), **Jump Buffer** istantaneo e **3 livelli di velocità (MACH 1 → 2 → 3)** con target scalato (`35..53` Ring).
- **8 ondate coreografate**: muri di bombe da saltare, archi di Ring aerei, **Sfere Blu (+3 Ring)**, **Bumper** rimbalzanti e **Boost Pad (+2 Ring)** che attivano il **Turbo Smash** per distruggere le bombe attraversandole (+1 Ring!).

### Level Editor Visuale Integrato (`F2`)
- **5 tab organizzate**: `TERRENO` (prato, terra, **Box Fill rettangolare**, **pareti di fondo** senza collisione che scendono da sole fino al terreno, isole sospese, pendenze 26°/45°, stampa Loop 360°, gomma), `GIMMICK` (Dash Pad, molle, ponti, crollo, **mensola di roccia e ponte di assi che crollano**, pendolo, piattaforme mobili, S-Tube, **Bumper**, **Blocchi Spingibili**, bolle, **Nastro**, **Fiamma**, **Ghiaccio**, **Liana**, **Sabbie**, **Neon**, **Anti-G**, **Laser**, e i gimmick plugin **Ventola, Pistone, Amaca, Zattera, Anello bussola, Aquilone**), `NEMICI` (classici + **Coconuts, Newtron, Sol, Masher**, e i badnik plugin: **Hopbot** e gli 8 delle Zone), `OGGETTI` (Ring, Giant Ring max 1, Monitor ciclabile, muri rompibili, rocce, spine, Starpost, cartello, palme, colonne tempio, cascate, **ciminiere**, **colate di lava**, **decorazioni del bioma**, Spawn), `BOSS` (**Wrecker, Giganorbi, Poseidon, Inferno, Vulcan, Frost, Blizzard, Thorn, Mantis, Drill, Pharaoh, Disco, Pinball, Guardian, Omega**, Animal Capsule, Cartello).
- **Boss dall'Editor**: arena bloccata esatta di 1 schermata, linea di trigger, finale a scelta tra **cartello nascosto** e **Animal Capsule**, avviso se lo spawn cade nell'arena.
- **Inspector** (`↖ SELEZIONA` / `V`): proprietà dell'oggetto selezionato (direzione di molle e Dash Pad, lunghezza ponti, maglie del pendolo, ampiezza/velocità delle piattaforme mobili, pattuglia dei Badnik, tipo/HP/nome del boss, larghezza/verso/velocità dei nastri, ritmo dei getti di fiamma e tipo fiamma/laser, parametri di ghiaccio, liane, sabbie mobili, piattaforme neon e campi anti-gravità); senza selezione mostra **nome del livello**, zona, **altezza della lava** e, se il livello ha la lava che sale, **tetto e velocità della salita**.
- **Trascina, seleziona, copia e incolla**: con `↖ SELEZIONA` si trascina qualunque oggetto (Ring, spine, Badnik, spawn, cartello, boss, capsule, loop, colonne anti-gravità); un riquadro seleziona una zona di tile da spostare, copiare (`Ctrl+C`), tagliare (`Ctrl+X`), incollare (`Ctrl+V`) o svuotare (`Canc`). La copia incollata resta sospesa sopra il livello finché non la si posa, e ogni modifica si annulla con un solo Undo. `∟ ANGOLO DRITTO` segna le pendenze e le curve della zona come bordi di rampa (il campo `flagged` del formato): chi le tocca le sente piane o verticali; una squadretta rosa le indica.
- **Libreria di blocchi** (`🧱 BLOCCHI`): pezzi riusabili, di serie o salvati da una zona scelta con terreno, oggetti e loop (`● CON OGGETTI` / `◌ SOLO TERRENO` decide che cosa si posa). Si preme `POSA` e ogni clic sulla mappa ne mette una copia, con l'anteprima sotto il cursore (`H` e `J` lo specchiano, `Esc` o il tasto destro per smettere); sul touch l'anteprima segue il dito, la croce sullo schermo sposta la vista e il blocco si posa quando si alza il dito. Specchiato di lato porta tutti gli oggetti girati (molle, pedane, percorsi, loop); sottosopra restano quelli sospesi, i muri e i rettangoli, e l'editor dice quanti ne lascia fuori.
- **Caricato solo quando serve**: l'editor è un file a parte che si scarica alla prima apertura (`F2`), così il gioco parte più leggero.
- **Guardia anti-interramento e smart floor-snap** con anteprima ghost sprite sotto il cursore.
- **Template di partenza** per tutti e 16 gli Act ufficiali, da un menu a tendina (dalla Zona 1 Emerald Coast alla Zona 8 Orbital Fortress).
- **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`), **Minimappa interattiva**, cambio **Bioma** tra gli 8 biomi (`EMERALD`, `RUINS`, `FOUNDRY`, `GLACIER`, `JUNGLE`, `DESERT`, `NEON`, `FORTRESS`), **Tema (`MATTINA` / `TRAMONTO`)**, **Acqua ON/OFF**, **Lava ON/OFF**, **Resize larghezza (`180 / 260 / 340` tile)** e **Playtest istantaneo (`F5`)**; dal cursore (`F6`) o da un segnapunti (`F7`) si parte e si rinasce con 10 anelli e 2 secondi di protezione, per provare anche un punto accanto a un nemico.
- **Fino a 8 slot di salvataggio** in `localStorage` con miniatura del livello.
- **Mappa intera dell'Act** (`map.html`, per il level design): tutto un Act della campagna, un livello di prova come il nuovo pilota o un livello salvato negli slot dell'editor (pulsante `🗺 MAPPA` dello slot), in un'immagine (100%, 50% o 25%), con la griglia delle schermate, i conti per schermata (anelli, nemici, monitor, gimmick, strade sovrapposte, altezza usata), il percorso del giocatore automatico colorato per velocità e una striscia con le strade una sopra l'altra; sopra, le misure dell'Act (`actMetrics.ts`) e un pulsante per scaricare il PNG.
- **Percorso automatico**. Con un boss il percorso arriva alla soglia dell'arena. Negli altri livelli il bot deve attivare il cartello o aprire la capsula. Se mancano entrambi misura il percorso fino al margine destro. Le prove con salti avanti sono segnalate a parte.
- **Condivisione & Persistenza**: salvataggio locale, Export/Import `.sonic.json` (con compressione RLE del terreno) e pulsante **`🔗 LINK`** che comprime il livello in `#level=...` (`deflate-raw` + base64url) caricabile direttamente aprendo l'URL!

### Menu, Boss Rush, Salvataggi & Audio 16-bit
- Intro cinematografica 16-bit + Title Screen con emblema alato, **grandi busti pixel-art Mega Drive animati a 3 frame** (`Sonic`, `Tails`, `Knuckles`, `Sonic & Tails`) e musica del Title Screen immediata.
- **Un solo menu a pagine** in font bitmap 16-bit, tutto in italiano: un tocco (o un clic) sceglie e usa la voce, con i tasti le frecce scelgono, `Invio` usa ed `Esc` torna indietro; `INDIETRO` è sempre in alto a sinistra. Sul telefono i comandi di gioco sullo schermo compaiono solo giocando. Ogni pagina ricorda l'ultima voce, e uscendo da un livello si torna alla pagina da cui si era partiti.
  - **AVVENTURA**: continua la partita salvata (il gioco salva da solo a ogni Act) o nuova partita, che chiede conferma se ce n'è una salvata.
  - **SCEGLI LIVELLO** (`L` dal titolo, dal menu e dalla pausa; Select del gamepad): i 16 Act in una griglia con veduta e tempo migliore, i **livelli di prova**, l'eroe, la partenza dall'inizio o **dal boss**, e **`SUPER: SI`** (7 smeraldi e 50 Ring solo per la partita in corso, nulla viene salvato). Le corse normali dall’inizio valgono per record e fantasmi. Solo Avventura modifica la partita di Continua.
  - **SFIDE**: **Boss Rush cronometrata** (tutti gli 8 boss Act 2 di fila con record migliore), stage speciale, stage bonus, fantasma del record.
  - **EDITOR**: apre l'editor o gioca l'ultimo livello salvato.
  - **OPZIONI**: `AUDIO`, `SCHERMO`, `COMANDI`, `MOSSE E AIUTI`.
- **Record degli Act**. Il gioco conserva separatamente il punteggio più alto e il tempo più breve. Il tempo in grigio è lo storico delle vecchie versioni (`MAPPA VECCHIA`), fino alla prima corsa completa in quell'Act; in verde è il nuovo record. I fantasmi ripartono dalla prima corsa valida.
- **Partite di prova**. Partenza dal boss, Super Sonic di prova e prove dell'editor lasciano invariati i record, i fantasmi e il salvataggio della campagna. Boss Rush ha il suo cronometro. Due livelli personalizzati diversi possono avere lo stesso nome e mantenere fantasmi distinti quando si gioca dallo slot o da un link.
- **Opzioni persistenti**: Volume Musica/SFX, Drop Dash ON/OFF, Peel-Out ON/OFF, **Coyote Time** e **Buffer del salto** ON/OFF (aggiunte moderne, non nei giochi originali; attive di serie), **fantasma del record** traslucido, **righe da televisore** (CRT), **formato `4:3` / `16:9`**, **dati tecnici in gioco (`F1`)**.
- **Ascolto di brani ed effetti** (Opzioni → `AUDIO`): ascolto di tutte le musiche (26) e di tutti gli effetti (51), con spettro dell'audio in uscita, durata e loop; funziona anche al tocco.
- **Tasti rimappabili** (Opzioni → `COMANDI`): sinistra, destra, su, giù, salto e pausa, fino a 6 tasti per azione. Le scorciatoie riservate (`F1`–`F12`, `R`, `M`, `F`, `L`, `T`, `Tab`, `Enter`, `Esc`, `Ctrl`, `Alt`, `Win`/`Cmd`, `Menu`, `Bloc Maiusc`) non si assegnano e l'ultimo tasto di un'azione non si toglie. I suggerimenti sotto lo schermo seguono i tasti scelti. Una seconda pagina, `TAILS IN DUE`, divide la tastiera fra due giocatori: accesa, giocando con Sonic e Tails i tasti di Tails (di serie `WASD` e `G`, si cambiano) guidano lui e l'eroe tiene gli altri suoi.
- **Meno lampi e scossoni** (Opzioni → `SCHERMO`): segue la preferenza di sistema «riduci movimento» finché non si sceglie. Niente tremolio della telecamera, dissolvenze nere invece che bianche, nessun lampeggio più veloce di 3 al secondo.
- **Gioco offline**: il sito pubblicato installa un service worker (`sw.js`, generato al build) che salva i file del gioco, poi scarica in sottofondo musiche ed effetti. Senza connessione il gioco si apre e si gioca; dopo un aggiornamento le schede già aperte restano sulla versione precedente.
- **Colonna sonora 16-bit per ogni schermata**: tracce dedicate per il menu, ciascuno Stage, Boss, Special Stage, Bonus Stage, Super Sonic, Annegamento, Act Clear, Game Over e Smeraldi (`.ogg` in `assets/orbinaut_audio/` + tracce FM originali `*_fm.ogg` in `assets/music/`), più SFX dedicati (`bumper`, `push`, `water_trail`, ecc.).
- **Controlli touch per mobile/tablet**: D-Pad grande (40% del lato corto dello schermo, il dito può uscire dal bordo senza perdere la direzione), Salto, Pausa e **Schermo intero** traslucidi, mostrati solo sui dispositivi touch. Su Android lo schermo intero gira il gioco in orizzontale; su iPhone, dove il browser non lo consente, il gioco si apre senza barre se aggiunto alla schermata Home.
- **Nemici e gimmick come plugin**: un nemico nuovo si scrive in un file a parte con `registerBadnikPlugin` (`create`, `step`, `draw`, parametri per l'Inspector) e un oggetto interattivo con `registerGimmickPlugin`. Una volta registrati compaiono nelle schede **NEMICI** e **GIMMICK** dell'editor, si muovono e colpiscono in gioco con le stesse regole dei badnik classici (chi arriva in attacco li distrugge, gli altri si fanno male), si salvano nei livelli e nei link condivisi. Un plugin che va in errore si spegne senza fermare il gioco. Esempi pronti da copiare in [`web/src/game/builtinPlugins.ts`](web/src/game/builtinPlugins.ts): **Hopbot**, robot a molla che salta verso l'eroe, e **Ventola**, corrente d'aria che spinge in alto. Guida completa in [`docs/PLUGINS.md`](docs/PLUGINS.md).
- **Installabile come web app**: manifest (`assets/manifest.webmanifest`) con icone normali e maskable, schermata di avvio e screenshot per la finestra di installazione. Su Android (Chrome, Edge, Samsung Internet) si installa dal menu del browser con **Installa app** / **Aggiungi a schermata Home** e si apre a tutto schermo in orizzontale, senza barre del browser; anche Chrome ed Edge su computer mostrano l'icona di installazione. Le icone sono disegnate da codice: per rigenerarle `node web/scripts/make-app-icons.mjs`.

---

## Comandi

| Azione | Tastiera | Gamepad |
|---|---|---|
| Muovi / Sterza / Accovacciati / Guarda su | `Frecce` o `W A S D` | D-Pad / Stick SX |
| Salto / Spindash / Drop Dash / Volo / Planata / Scudi / Pad-Flipper Bonus | `Spazio` / `Z` / `X` / `K` / `J` | A / B |
| Super Peel-Out (Sonic, da fermo) | `Su` + `Salto` (tieni `Su` 0.5s, rilascia) | Su + A |
| Tails Co-op Carry (Duo Sonic & Tails, in aria) | `Su` + `Salto` (rilascio: `Giù` + `Salto`) | Su + A |
| **Secondo giocatore** (Duo Sonic & Tails): guida Tails; dopo 10 secondi senza comandi torna il computer | `W A S D` + `G`, se accesi in Opzioni → `COMANDI` → `TAILS IN DUE` | Secondo gamepad, qualunque comando |
| Trasformazione Super Sonic (≥ 3 Smeraldi, ≥ 50 Ring) | `Salto` due volte in aria | A × 2 in aria |
| **Volo Super Sonic (8 direzioni) & Super Dash** | `Salto` in aria da Super (`Salto` = Super Dash, `Giù + Salto` = esci / Drop Dash) | A in aria |
| Pausa / Conferma Menu / **Salta Conteggio Act Clear** | `Esc` / `P` / `Enter` (`Salto` o `Enter` sull'Act Clear) | Start / A |
| Indietro nei menu | `Esc` / `P` | B / Cerchio |
| Scegli livello (titolo, menu, pausa) | `L` | Select / Back |
| Respawn rapido | `R` | — |
| Toggle Debug SPG (sensori, hitbox, stato) | `F1` | — |
| Apri / Chiudi Level Editor | `F2` | — |
| Playtest immediato (nell'Editor) | `F5` (`F6` dal cursore, `F7` dall'ultimo segnapunti prima del cursore) | — |
| Editor: zoom 100/50/25%, misura dello strumento | `-` `+`, `[` `]` | — |
| Editor: pennello (strato pieno/A/B/davanti, specchia, capovolgi) | `L`, `H`, `J` | — |
| Editor: traiettorie di salto, percorso automatico | `T`, `P` | — |
| Muta / Riattiva Musica | `M` | — |
| Schermo intero (anche pulsante ⛶ touch e nella barra comandi) | `F` | — |

Muovi, Salto e Pausa si cambiano in Opzioni → `COMANDI`. Della Pausa si cambia solo `P`: `Esc` mette sempre in pausa, `Enter` conferma sempre nei menu.

---

## Struttura del Repository

```text
.
├── web/                        # Motore Web principale (TypeScript + Vite + Vitest)
│   ├── index.html              # Viewport 424x240, stili CRT/4:3 e barra Editor
│   ├── map.html                # Mappa intera di un Act, per il level design
│   ├── src/
│   │   ├── main.ts             # Game loop 60Hz, menu, audio routing, #level= loader, editor caricato a richiesta (il passo di gioco è in game/stageSim.ts)
│   │   ├── actMap.ts           # La pagina della mappa intera: l'Act disegnato dal renderer, griglia delle schermate, conti, percorso del giocatore automatico
│   │   ├── engine/             # Core SPG zero-DOM deterministico a 60Hz (esportato da index.ts)
│   │   │   ├── index.ts        # Barrel libreria core riutilizzabile senza dipendenze DOM
│   │   │   ├── constants.ts    # Costanti fisiche SPG 1:1 (inclusi Coyote Time & Jump Buffer)
│   │   │   ├── tiles.ts        # Height-map 16x16, angoli 0..255, angolo segnalato, solidità lrb_only, tile capovolte e maschere hex
│   │   │   ├── terrain.ts      # Sensori dual-plane A/B, strati e switcher manuali + stampLoop 360° multi-misura (5..16)
│   │   │   ├── terrainShapes.ts # Generatori zero-DOM di curve di raggio qualsiasi, quarter-pipe, half-pipe e rampe di lancio
│   │   │   ├── rockCanvas.ts   # Roccia disegnata a curve libere, strade a tratti dritti e curve di lancio: figura in pixel riempita e scavata, poi tile con maschera e angolo esatti
│   │   │   ├── tileBlocks.ts   # Libreria zero-DOM di blocchi di tile riusabili (cattura, specchiatura H/V, posa con rimappatura customTiles e strati A/B)
│   │   │   ├── player.ts       # Fisica Sonic/Tails/Knuckles, Super Flight, climb_ledge, Acqua
│   │   │   ├── sidekick.ts     # AI Tails Sidekick + Co-op Flight Carry + secondo giocatore (secondo gamepad o tastiera in due)
│   │   │   ├── rng.ts          # Numeri pseudocasuali con seme (al posto di Math.random)
│   │   │   ├── animator.ts     # Macchina a stati animazioni multi-personaggio
│   │   │   ├── screenCoords.ts # Coordinate schermo ↔ canvas (anche con le bande del 4:3)
│   │   │   ├── frameInterp.ts  # Disegno interpolato sugli schermi oltre 60 Hz (frequenza misurata; camera, eroi, oggetti mobili, particelle, tronchi dei ponti e lava a metà strada; anche menu, Special e Bonus Stage, finale, dissolvenze e cartello del titolo)
│   │   │   └── camera.ts       # Camera Box Mania + Boss 1-screen Arena Lock, confini per zona, sguardo 104/88 px, eroe 16 px sopra il centro, inquadratura per due giocatori
│   │   ├── game/
│   │   │   ├── plugins.ts      # Plugin API per Badnik e Gimmick custom: solidi a scatola, collegamenti, livello di disegno, rinascita, suoni; biomi (stile proprio, sfondo di un bioma di serie) e musiche con introduzione
│   │   │   ├── objectRegistry.ts # Registro unico degli oggetti: per ogni elenco salvataggio, caricamento, posizione, gomma e riquadro
│   │   │   ├── builtinPlugins.ts # Plugin di esempio: nemico Hopbot e gimmick Ventola
│   │   │   ├── zoneBadniks.ts  # Gli 8 Badnik plugin delle Zone (uno per bioma)
│   │   │   ├── campaignBadniks.ts # Dove compaiono i Badnik delle Zone nei 16 Act della campagna
│   │   │   ├── zoneGimmicks.ts # I 5 gimmick plugin delle Zone (Pistone, Amaca, Zattera, Anello bussola, Aquilone)
│   │   │   ├── stockGimmicks.ts # I 7 gimmick di serie (molla in 8 direzioni, piattaforma e tubo su un percorso, cavatappi, interruttore, porta, corrente)
│   │   │   ├── demoLevels.ts   # Registro dei livelli di prova condiviso da editor e mappa
│   │   │   ├── objects.ts      # Ring, Molle, Dash Pad, Monitor, Ponti, Badnik, Boss, Capsule (aggiornamento)
│   │   │   ├── objectTypes.ts  # Tipi e costanti degli oggetti (ri-esportati da objects.ts)
│   │   │   ├── levelEmeraldCoast.ts      # Tipi dei livelli (LevelData, LoopPlacement); riesporta il costruttore della Zone 1 Act 1
│   │   │   ├── levelEmeraldCoastAct1.ts  # Zone 1 Act 1: livello pilota della Milestone 7 (tre strade vicine unite dagli aquiloni, quattro tempi)
│   │   │   ├── levelCoastPilot.ts  # Nuovo pilota di Emerald Coast, rifatto un pezzo alla volta dopo lo studio dei riferimenti (pezzo 1: tre strade 20 tile l'una sopra l'altra); livello di prova
│   │   │   ├── levelKiteBay.ts     # Baia degli Aquiloni, rotte in volo e recuperi sotto i moli
│   │   │   ├── levelCoastBlocks.ts # La nuova Emerald Coast a blocchi: il terreno dell'Act intero in sei luoghi, tre strade, torri da scalare, ponti di assi che cedono, relitto e faro; livello di prova senza nemici
│   │   │   ├── levelHollowCape.ts  # «Il capo scavato», primo luogo della nuova Emerald Coast: roccia a pezzi corti, scale di piattaforme, spaccature che uniscono le strade, cava a due piani, pozzo con la corrente, isole sul mare, gradoni; livello di prova
│   │   │   ├── levelEmeraldCoastAct2.ts  # Zone 1 Act 2 (Tramonto + Laguna)
│   │   │   ├── levelHydroRuins.ts        # Zone 2 Act 1 Hydro Ruins (Tempio Sommerso)
│   │   │   ├── levelHydroRuinsAct2.ts    # Zone 2 Act 2 (Water Skimming + Boss Poseidon)
│   │   │   ├── levelVolcanoFoundry.ts    # Zone 3 Act 1 Volcano Foundry (Lava + Boss Inferno)
│   │   │   ├── levelVolcanoFoundryAct2.ts # Zone 3 Act 2 (Lava che sale + Boss Vulcan)
│   │   │   ├── levelKit.ts               # Kit dei percorsi delle Zone 4–8 (3 percorsi, loop, set piece, arena)
│   │   │   ├── levelZones.ts             # Le 10 ricette degli Act delle Zone 4–8
│   │   │   ├── zoneBosses.ts             # I 10 boss delle Zone 4–8 (macchine a stati, Fase 2)
│   │   │   ├── stages.ts                 # Registro degli Act (carica i 16 JSON da levels/*.json, ordine campagna, partenza dal boss)
│   │   │   ├── stageBuilders.ts          # Costruttori procedurali originali dei 16 Act (usati dai test di regressione, non dal bundle di gioco)
│   │   │   ├── levels/                   # I 16 Act della campagna in formato SonicLevelJSON (act1.json..fortress2.json)
│   │   │   ├── stageSim.ts               # Passo di gioco senza grafica (eroe, Tails, oggetti, camera): lo usano gioco e test
│   │   │   ├── biome.ts                  # Gli 8 biomi (emerald, ruins, foundry, ice, jungle, desert, neon, fortress) e quelli dei plugin
│   │   │   ├── specialStage.ts           # Special Stage pseudo-3D ("Emerald Rush")
│   │   │   ├── bonusStage.ts             # Pinball Bonus Stage (portale Starpost)
│   │   │   ├── capsuleBreak.ts           # La capsula degli animali che trema, si spacca e libera gli animali a ondate
│   │   │   ├── editor.ts                 # Level Editor visuale completo (in sviluppo salva anche gli Act della campagna su disco)
│   │   │   ├── editorTools.ts            # Strumenti dell'editor in una tabella: posa, appoggio, anteprima; pennello (strato, capovolgimenti) e forme
│   │   │   ├── editorPreview.ts          # Zoom della vista, traiettorie di salto (con molle e oggetti) e percorso automatico dell'editor, avvisi per chi usa il dito (senza DOM)
│   │   │   ├── autoRunner.ts             # Giocatore automatico comune a test ed editor (runBot)
│   │   │   ├── mapLevels.ts              # Elenco dei livelli della mappa intera: campagna, livelli di prova e slot dell'editor
│   │   │   ├── actMetrics.ts             # Misure di un Act per il level design: strade sovrapposte, altezza usata, oggetti per schermata, gruppi di anelli, percorso
│   │   │   ├── editorOps.ts              # Boss/Capsule, selezione e Inspector (logica pura, testata)
│   │   │   ├── editorRegion.ts           # Trascinamento, selezione a riquadro, copia/taglia/incolla (anche customTiles, A/B e switcher)
│   │   │   ├── blockLibrary.ts           # Libreria persistente di blocchi riusabili dell'Editor (localStorage, export/import JSON, 6 blocchi base)
│   │   │   ├── levelValidation.ts        # Controllo dei livelli caricati da file o link
│   │   │   ├── waterRules.ts             # Regole per i pesci che saltano e le cascate (dal mare, sotto una strada; dal bordo della roccia fino all'acqua)
│   │   │   ├── levelSlots.ts             # Slot di salvataggio multipli con miniatura
│   │   │   ├── levelSerializer.ts        # Serializzazione portabile SonicLevelJSON + RLE (incluse phase/cloakAlpha dei nemici)
│   │   │   ├── levelShare.ts             # Compressione URL #level=, Box Fill, Map Resize libero (W 40..2048, H 20..256)
│   │   │   ├── runRecords.ts             # Punteggio massimo e tempo minimo per Act
│   │   │   ├── ghost.ts                  # Time Attack Ghost Recorder & Playback
│   │   │   ├── audio.ts                  # Gestore musica FM, SFX e Speed Shoes pitch (max 3 musiche in memoria), introduzioni e punti del loop (quelli delle tracce di Orbinaut Framework)
│   │   │   ├── soundCheck.ts             # Schermata Sound Check (musiche ed effetti)
│   │   │   ├── controlsScreen.ts         # Schermata TASTI (rimappatura)
│   │   │   ├── accessibility.ts          # Tasti salvati e opzione «riduci lampi e scossoni»
│   │   │   ├── offline.ts                # Registrazione del service worker
│   │   │   ├── loadOrder.ts              # Ordine di caricamento delle immagini: prima la schermata d'apertura, poi i menu, poi il resto; l'introduzione aspetta le sue
│   │   │   ├── menuPages.ts              # Pagine del menu senza grafica: voci, posti, frecce, tocchi; anche le voci della pausa
│   │   │   ├── lazyLoad.ts               # Caricamento alla prima richiesta (l'editor)
│   │   │   ├── fullscreen.ts             # Schermo intero e orientamento
│   │   │   ├── keyRepeat.ts              # Ripetizione del tasto tenuto premuto nei menu (scatta subito, poi dopo 20 fotogrammi ogni 6)
│   │   │   └── input.ts                  # Tastiera + Gamepad API (il secondo gamepad o i tasti di Tails guidano Tails) + controlli Touch, frecce con ripetizione per i menu
│   │   ├── build/
│   │   │   ├── unpublishedAssets.ts      # Asset tolti da web/dist al build (non usati dal gioco)
│   │   │   ├── serviceWorker.ts          # Genera dist/sw.js con l'elenco dei file pubblicati
│   │   │   ├── campaignDevSave.ts        # Formattazione e validazione del salvataggio Act della campagna in sviluppo (POST /__dev/save-stage)
│   │   │   └── chunks.ts                 # Il motore in un file a parte nel build
│   │   └── gfx/
│   │       ├── pixelAtlas.ts   # Loader atlas da assets/orbinaut/manifest.json + sprite generati e immagini dei plugin
│   │       ├── biomeAtmosphere.ts # Acqua dei biomi; meteo e acqua propri dei plugin di bioma
│   │       ├── biomeImages.ts  # Immagini, cielo e molle propri dei plugin di bioma
│   │       ├── biomeLooks.ts   # Scenografie, nemici e respingenti del gioco ridisegnati dai plugin di bioma
│   │       ├── biomeStyle.ts   # Tabella di stile per bioma (texture, piattaforme, muri)
│   │       ├── foundryArt.ts   # Pixel-art procedurale di Volcano Foundry (mattoni, piastre, crepe di magma)
│   │       ├── zoneArt.ts      # Texture di terreno e piattaforme delle Zone 4–8 (piani delle murature e dei pannelli)
│   │       ├── zoneBackdrop.ts # Parallax delle Zone 4–8 (nebulosa a dithering nella Zona 8)
│   │       ├── zoneBadnikArt.ts # Pixel-art degli 8 Badnik delle Zone
│   │       ├── zoneGimmickArt.ts # Pixel-art dei 5 gimmick delle Zone
│   │       ├── ledgeArt.ts     # Pixel-art del ponte di assi che crolla (assi e funi)
│   │       ├── stockGimmickArt.ts # Pixel-art dei 7 gimmick di serie
│   │       ├── springArt.ts    # Molle con il disegno del bioma (base, spirale, cuscinetto rosso o giallo)
│   │       ├── heroRollArt.ts  # Eroi visti da ogni lato sul cavatappi: modello di volumi semplici disegnato in pixel
│   │       ├── pluginArt.ts    # Disegno dei plugin e dei loro proiettili
│   │       ├── soundCheckArt.ts / controlsArt.ts / editorRegionArt.ts # Schermate Sound Check e TASTI, riquadri dell'editor
│   │       ├── zoneObjectsArt.ts # Gimmick, proiettili e decorazioni delle Zone 4–8
│   │       ├── zoneBossArt.ts  # Sprite e segnali d'attacco dei 10 boss nuovi
│   │       ├── omegaBossArt.ts # Il telaio del boss finale (cresta ad arco, gondole, mascella, ali della Fase 2)
│   │       ├── menuRenderer.ts # Schermate dei menu (titolo, pagine del menu, comandi, brani, finale), separate dal mondo
│   │       ├── menuPagesArt.ts # Disegno delle pagine del menu (elenchi, griglia degli Act, riquadro con la spiegazione)
│   │       └── renderer.ts     # Renderer 16-bit pixel-art del mondo (biomi, lava, HUD)
│   ├── scripts/
│   │   ├── pick-masonry-seeds.ts  # Sceglie il seme delle murature delle Zone 4–6
│   │   ├── make-app-icons.mjs     # Icone della web app
│   │   └── generate_fm_ost.py     # Tracce FM originali
│   └── tests/
│       ├── physics.test.ts        # Fisica SPG, boss, badnik, gimmick, portale del bonus (33 test)
│       ├── spg.test.ts            # Regole della SPG in tabelle numeriche, abilità, solidità lrb_only, aggancio al suolo, portata dei sensori, scivolata di Knuckles oltre un bordo, spinta del volo e trasporto di Tails, scatola dell'Insta-Shield e attacco di Tails in volo compresi (181 test)
│       ├── collisionSweep.test.ts # Collisione in aria fino a 16 px per frame: muri, pavimenti e soffitti sottili mai attraversati, tile lrb_only aperte solo sopra, atterraggi veloci, voli bassi, cigli delle curve di lancio (14 test)
│       ├── terrainShapes.test.ts  # Maschere custom in JSON, solidità lrb_only, curve/quarter-pipe/half-pipe/rampe/loop 5..16, strati A/B e switcher manuali (29 test)
│       ├── rockCanvas.test.ts     # Roccia a curve: forma uguale pixel per pixel, angoli entro 3 gradi e mezzo, spigoli, strade dritte, gradini e curve di lancio, Knuckles sotto un soffitto, erba in ogni colonna, corse su colline e onda (11 test)
│       ├── blockMirror.test.ts    # Blocchi specchiati con i loro oggetti: ogni elenco del registro, blocco e specchio giocati a confronto, plugin di altri (24 test)
│       ├── tileBlocks.test.ts     # Libreria di blocchi riusabili: cattura, specchiatura H/V, rimappatura customTiles, fisica su blocchi stampati, storage e JSON, posa con un clic, oggetti e loop nei blocchi (18 test)
│       ├── signpost.test.ts       # Il cartello che cade dopo il boss: dritto senza colpi, fatto saltare da ogni eroe, punti per colpo, dentro l'arena (5 test)
│       ├── capsule.test.ts        # La capsula degli animali: tremito, rottura, pezzi che volano via, tre ondate di animali, sempre uguale (4 test)
│       ├── runRecords.test.ts     # Record indipendenti, prove, fantasmi per livello e compatibilità dei salvataggi (7 test)
│       ├── actMetrics.test.ts     # Misure della mappa intera: pavimenti e spazio sopra, strade sovrapposte, conti per schermata, gruppi di anelli, percorso uguale al giocatore automatico, slot dell'editor e arrivo effettivo (10 test)
│       ├── campaignJson.test.ts   # Campagna in file JSON (16 Act), phase/cloakAlpha dei nemici, resize libero W×H, validazione salvataggio dev, id dei tile in SONIC_LEVEL_JSON.md (10 test)
│       ├── drops.test.ts          # Prove di caduta e di corsa a tappeto su tutti gli Act: atterraggio, mai dentro né attraverso, mai con l'angolo del soffitto; cima e spalle dei loop (34 test)
│       ├── emeraldCoastAct1.test.ts # Emerald Coast Act 1: tempi e strade vicine, terreno vario, tratti piani, roccia sostenuta, crolli, ponti di assi senza nemici, pesci e cascate, strada alta più veloce, salto tra le scogliere, aquiloni, anello gigante, uscite dal mare senza colpi, Gabbiadroni, nemici per tempo e tre segnapunti, attraversamento dalla partenza e da ogni segnapunti con tre eroi (18 test)
│       ├── coastPilot.test.ts     # Nuovo pilota, pezzo 1: tre strade 20 tile l'una sopra l'altra scelte con corsa e salto, finestra, aquiloni, varco, pozzo con la molla, monitor fuori dalla corsa ma raggiungibili, nessun nemico dove si atterra o si cade né sotto il salto del varco (in più fasi dei nemici), segnapunti toccato da ogni strada a ogni velocità, almeno sette tipi di nemici distribuiti sulle tre strade, acceleratore e molla di ritorno, roccia sostenuta, pesce sotto il ponte di tronchi, uscite dal mare, misure dentro gli obiettivi dello studio, attraversamento con tre eroi (37 test)
│       ├── kiteBay.test.ts        # Salvataggio, vela e tre itinerari con i tre personaggi
│       ├── coastBlocks.test.ts    # Emerald Coast a blocchi: lunghezza, poche rampe basse, cadute, tre strade, giri della morte, molle, torri, uscita dal mare, ponti che cedono, da ogni pavimento si riparte (25 test)
│       ├── hollowCape.test.ts     # «Il capo scavato»: lunghezza dei pezzi, le strade dei tre eroi, scale, spaccature, ponte che cede, curve di lancio, muro da rompere, corrente del pozzo, uscita dal mare, da ogni pavimento si riparte, nemici sempre visibili in tempo (27 test)
│       ├── waterRules.test.ts     # Pesci e cascate: regole su lagune di prova e su tutti i 16 Act (eccezione scritta: gli acquedotti di Hydro Ruins) (10 test)
│       ├── editorV3.test.ts       # Boss/Capsule dall'Editor, Inspector, slot (11 test)
│       ├── editorRegion.test.ts   # Trascinamento, selezione, copia/incolla nell'editor (anche customTiles, strati A/B/FG e switcher) (36 test)
│       ├── editorTools.test.ts    # Tabella degli strumenti dell'editor: posa di ogni strumento, appoggio, pennello, forme e misure, gomma, playtest da un punto e partenza accanto a un nemico (108 test)
│       ├── editorTouch.test.ts    # Editor vero su una pagina finta: posare un blocco col dito, anteprima che lo segue, secondo dito, gesto interrotto, la croce che sposta la vista, avvisi coi nomi dei pulsanti invece dei tasti (5 test)
│       ├── editorPreview.test.ts  # Zoom dell'editor, traiettorie di salto con molle e oggetti, percorso automatico, tasti su tastiere diverse (15 test)
│       ├── volcanoFoundry.test.ts # Zona 3: lava, nastri, getti, boss Inferno, editor (15 test)
│       ├── volcanoFoundryAct2.test.ts # Zona 3 Act 2: pozzo, lava che sale, boss Vulcan (15 test)
│       ├── stages.test.ts         # Elenco degli Act, campagna, segnapunti e monitor per Act, partenza dal boss, Super Sonic e Tails (21 test)
│       ├── camera.test.ts         # Camera: confini per zona, distanze dello sguardo e altezza dell'eroe, disegno interpolato oltre 60 Hz anche su piattaforme mobili, ponti, particelle e lava che sale, strumento e salvataggio dei confini (19 test)
│       ├── stageSim.test.ts       # Passo di gioco senza grafica: determinismo, seme, niente Math.random, morte e rinascita, anelli e protezione di partenza, eventi da morti, comandi bloccati, fermo sui colpi, boss, Tails, camera, passaggio da un Act all'altro (18 test)
│       ├── secondPlayer.test.ts   # Secondo giocatore: il secondo gamepad prende Tails e lo guida senza ritardo, ritorno al computer dopo 10 secondi, fuori schermo per 5 secondi, volo con l'eroe, comandi bloccati, i due gamepad, la tastiera in due, oggetti, nemici e boss che lo toccano senza costare anelli o vite, acqua e ritorno in volo, camera per due (38 test)
│       ├── zones.test.ts          # Zone 4–8: percorsi, attraversamento, gimmick, boss e disegno del boss finale, editor, menu (150 test)
│       ├── superAndPolish.test.ts # Super Flight, Coyote/Jump Buffer (anche spenti), climb_ledge, Special/Bonus, Boss Ph2 (16 test)
│       ├── milestone5.test.ts     # Core engine zero-DOM barrel & Plugin API (4 test)
│       ├── biomeLooks.test.ts     # Scenografie, cascate, nemici, colpi, respingenti e sbuffi di un plugin di bioma, nel gioco e nell'editor (17 test)
│       ├── biomePlugins.test.ts   # Plugin di bioma (editor, salvataggi, stile, sfondo, musica, immagini e cielo propri, molle, meteo e acqua propri) e musiche con introduzione e loop, anche quelle di serie contro la durata vera dei file (33 test)
│       ├── menuRenderer.test.ts   # Menu disegnati a parte dal mondo (2 test)
│       ├── smoothScreens.test.ts  # Menu, Special Stage e Bonus Stage lisci oltre 60 Hz: metà strada fra due passi, gioco identico, disegni su pixel interi (5 test)
│       ├── pluginWiring.test.ts   # Plugin collegati a gioco, editor, salvataggi e validazione (12 test)
│       ├── pluginApi.test.ts      # Plugin API estesa: solidi a scatola, interruttore → porta, rinascita, suoni, livello di disegno, scatole che schiacciano, badnik spenti (15 test)
│       ├── objectRegistry.test.ts # Registro unico degli oggetti: elenchi, salvataggio e caricamento identici, gomma, ridimensionamento, riquadri (23 test)
│       ├── backWalls.test.ts      # Pareti di fondo: discesa fino al terreno, tile intere, salvataggio e controllo dei file, nessuna collisione, strumento, maniglia, gomma e trascinamento nell'editor (7 test)
│       ├── crumbleLedges.test.ts  # Crolli: ponte di assi un'asse alla volta, ritorno dopo 5 secondi, di corsa con i tre eroi, mensola di roccia, crolli anche sotto Tails, salvataggio dello stile, strumenti e Inspector (12 test)
│       ├── zoneBadniks.test.ts    # Gli 8 Badnik delle Zone (41 test)
│       ├── newtron.test.ts        # Newtron: mimetizzato lontano, intero e pieno a una schermata dall'eroe e fra un colpo e l'altro, fotogrammi a puntini solo mentre compare, visto prima del colpo a ogni velocità, torna mimetizzato piano (11 test)
│       ├── campaignBadniks.test.ts # I Badnik delle Zone nella campagna: posti, trappole, difficoltà, mensole, sostituzioni, ritocchi, attraversamento dei 16 Act con tre ritardi di partenza e dei tratti con gli acceleratori spostati, colpi nuovi con il giocatore vulnerabile, getti di fiamma spostati (47 test)
│       ├── zoneGimmicks.test.ts   # I 5 gimmick delle Zone (35 test)
│       ├── seaKite.test.ts        # Aquilone: presa di corsa, rotta, Salto e fine rotta, ritorno al palo, velocità in fondo alla rotta, Tails, Tails del secondo giocatore, roccia, muri e bordo della mappa, colpi, errore del plugin, mosse da non interrompere, rinascita, determinismo (15 test)
│       ├── stockGimmicks.test.ts  # I 7 gimmick di serie: molle, percorsi, tubo di vetro, cavatappi a doppia spirale, interruttore e porta, corrente, stelo del Pistone, salvataggi, determinismo (28 test)
│       ├── springArt.test.ts      # Molle per bioma: misure e fotogrammi delle classiche, tinte, cuscinetto negli stessi punti, base sul pavimento, segno del bioma, spirale continua, plugin di bioma, gioco ed editor, molla in 8 direzioni (9 test)
│       ├── heroRoll.test.ts       # Eroi sul cavatappi: disegni di ogni passo del giro, colori degli sprite, piedi sulla rotaia, da sopra e da sotto, passaggio dallo sprite al modello, Super Sonic, scie e altre pose nel gioco, il fantasma della prova a tempo (12 test)
│       ├── demoLevels.test.ts     # Livello di prova: lanci e salti da ogni punto (31 test)
│       ├── zoneArt.test.ts        # Texture delle Zone 3–8: piani, giunti, contorni, cuciture, pannelli (29 test)
│       ├── qualityFixes.test.ts   # Correzioni del motore (spine, oggetti contro i muri) (13 test)
│       ├── soundCheck.test.ts     # Sound Check (25 test)
│       ├── accessibility.test.ts  # Tasti rimappabili e riduci lampi (33 test)
│       ├── keyRepeat.test.ts      # Ripetizione del tasto tenuto premuto nei menu, anche da InputManager (4 test)
│       ├── offline.test.ts        # Service worker e gioco offline (27 test)
│       ├── loadOrder.test.ts      # Immagini scaricate a gruppi, introduzione che aspetta la schermata d'apertura, attesa massima di dieci secondi (5 test)
│       ├── menuPages.test.ts      # Pagine del menu: tutto raggiungibile col dito e con le frecce, voci che non si coprono, scritte che ci stanno, doppi tocchi innocui (14 test)
│       ├── codeSplit.test.ts      # Editor caricato a richiesta, motore a parte, tipi degli oggetti (5 test)
│       ├── lazyLoad.test.ts       # Caricamento dell'editor: aperture ripetute, uscita, nuovo tentativo (5 test)
│       ├── docs.test.ts           # Link e file citati nella documentazione, cartelle dell'albero (5 test)
│       ├── assetPublishing.test.ts # Nessun asset usato escluso dal build, nessun asset escluso nominato (5 test)
│       ├── audioCache.test.ts     # Cache delle musiche limitata a 3 tracce (4 test)
│       └── kit.ts                 # Attrezzi comuni dei test: tasti, stato, passo di gioco (StageSim); il giocatore automatico viene da src/game/autoRunner.ts
├── assets/
│   ├── orbinaut/               # Sprite 16-bit + manifest.json (personaggi, busti Title Screen, biomi, boss, UI)
│   ├── orbinaut_audio/         # Effetti sonori e musiche 16-bit (OGG Vorbis)
│   ├── music/                  # Colonne sonore originali in sintesi FM 16-bit
│   └── raw/ backgrounds/ sprites/ tiles/ sfx/ # Sorgenti degli strumenti in tools/, non pubblicati
├── docs/
│   ├── screenshots/            # Screenshot gameplay 848×480 per README & SAGE Expo
│   ├── SONIC_LEVEL_JSON.md     # Specifica formato livelli & URL #level=
│   ├── PLUGINS.md              # Come si scrivono nemici e gimmick; plugin di serie
│   ├── RIFERIMENTI_LEVEL_DESIGN.md # Tre primi Act dei Sonic classici misurati, confronto e obiettivi per il pilota
│   ├── TAVOLO_CAPO.md      # Foglio comune (proprietario, Claude, Codex, Antigravity) sulla nuova Emerald Coast: fatti, schizzo, domande
│   ├── schizzi/                # Schizzi originali dei livelli in discussione
│   └── DEPLOY_VPS.md           # Guida deploy statico VPS (Nginx / Caddy)
├── scripts/
│   └── deploy-vps.sh           # Script one-command di aggiornamento & build su VPS
├── AGENTS.md                   # Comandi e regole per chi lavora al progetto (anche agenti AI)
├── CLAUDE.md                   # Rimanda ad AGENTS.md (per Claude Code)
├── ROADMAP.md                  # Milestone fatte e in corso, principi di level design
├── LICENSE                     # Licenza MIT del codice (esclusi marchi SEGA e asset di terzi)
├── .nvmrc                      # Versione di Node (26), usata anche dalla CI
├── .github/workflows/
│   └── deploy-pages.yml        # Deploy automatico su GitHub Pages
├── src/ & tests/ & Makefile    # Prototipo nativo storico in C/Raylib
└── references/                 # Specifiche SPG (fisica e loop)
```

---

## Note sugli Asset e Licenza

> **Fan game non ufficiale, gratuito e senza scopo di lucro.** Questo progetto non è affiliato, sponsorizzato né approvato da SEGA. *Sonic the Hedgehog* e tutti i nomi, i personaggi e i marchi collegati appartengono a **SEGA Corporation**. Il gioco non viene venduto e non accetta donazioni.

- **Codice**: il codice sorgente originale del progetto è rilasciato con licenza **MIT** (vedi [`LICENSE`](LICENSE)).
- **Personaggi e marchi SEGA**: esclusi dalla licenza MIT. Non possono essere riutilizzati sulla base di questa licenza.
- **Asset di terze parti**: gli sprite, gli effetti sonori e le musiche `.ogg` in `assets/orbinaut/` e `assets/orbinaut_audio/` includono asset di **Orbinaut Framework**, che restano soggetti alle condizioni dei rispettivi autori e non sono coperti dalla licenza MIT di questo progetto.
- **Crediti — [Orbinaut Framework](https://github.com/TrianglyRU/OrbinautFramework) di Team Orbinaut**: Copyright (c) 2024 Triangly, [licenza MIT](https://github.com/TrianglyRU/OrbinautFramework/blob/master/LICENSE.md). Per i fan game gli autori ne consentono l'uso solo **senza scopo di lucro** e chiedono di essere citati come *Team Orbinaut*. Queste condizioni riguardano il lavoro del team, non i personaggi, la grafica e le musiche che appartengono a SEGA o ad altri titolari. Grazie a Triangly, Michael Gallinago, techncolour, Natufox e a tutto il team.
- **Asset creati per il progetto**: sprite pixel-art 16-bit e colonne sonore FM create ad hoc (Eggmobile, Wrecking Ball, Dash Pad, emblema titolo, palme EHZ, sprite posteriori Special Stage, colonne/pietre Hydro Ruins, tracce `*_fm`). Texture e sprite di Volcano Foundry e le texture del terreno delle Zone 4–8 sono generati in codice (`web/src/gfx/foundryArt.ts`, `web/src/gfx/zoneArt.ts`), come i Badnik e i gimmick delle Zone. Le immagini sorgente in `assets/raw/` servono agli script di `tools/` e non sono incluse nella build del gioco.
- **Codice di terze parti**: `vendor/raylib/` mantiene la propria licenza (`vendor/raylib/LICENSE`).
- **Audio compresso in OGG Vorbis qualità 5** (08/12/2026): musiche ed effetti passano da 34 a 10,6 MB, con lo stesso numero di campioni degli originali (i loop restano senza stacchi). I file prima della conversione sono nella cronologia git. Per aggiungere un suono nuovo, convertilo così e punta `web/src/game/audio.ts` al file `.ogg`:
  ```bash
  ffmpeg -i nuovo.wav -map_metadata -1 -c:a libvorbis -q:a 5 nuovo.ogg
  ```
  Le tracce rigenerate da `web/scripts/generate_fm_ost.py` escono in WAV: vanno convertite allo stesso modo.
