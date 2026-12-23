# Specifica `SonicLevelJSON` (v1)

`SonicLevelJSON` è il formato portabile e compresso usato da **Sonic SPG Engine** per:
- i **16 Act della campagna** (`web/src/game/levels/<id>.json`), caricati da `web/src/game/stages.ts` e salvabili direttamente dall'Editor in sviluppo (`npm run dev`);
- salvare livelli custom negli 8 slot `localStorage` dell'Editor (`F2`);
- esportare/importare file `.sonic.json`;
- condividere livelli giocabili istantaneamente tramite URL `#level=<base64url>` (`deflate-raw` in `web/src/game/levelShare.ts`).

---

## 1. Struttura Top-Level

| Campo | Tipo | Obbligatorio | Descrizione |
|---|---|:-:|---|
| `version` | `1` | Sì | Versione schema corrente (`1`). |
| `name` | `string` | Sì | Nome personalizzato del livello (max 40 caratteri). |
| `zoneName` | `string` | Sì | Nome Zona mostrato su Title Card (es. `"EMERALD COAST"`). |
| `actNumber` | `1 \| 2` | Sì | Numero atto (`1` o `2`). |
| `biome` | `BiomeId` | No | Uno tra `'emerald' \| 'ruins' \| 'foundry' \| 'ice' \| 'jungle' \| 'desert' \| 'neon' \| 'fortress'` (default `'emerald'`). |
| `theme` | `'morning' \| 'sunset'` | Sì | Illuminazione cielo e atmosfera (`'sunset'` su Glacier attiva la bufera). |
| `waterLevelY` | `number \| null` | No | Coordinata Y (px) del livello acqua; `null`/omesso = asciutto. |
| `lavaLevelY` | `number \| null` | No | Coordinata Y (px) della superficie lava; `null`/omesso = nessuna lava. |
| `lavaRise` | `object \| null` | No | Pozzo lava ascendente: `{ triggerX, stopX, topY, speed, rumbleFrames }`. |
| `width` | `number` | Sì | Larghezza mappa in tile 16×16 (clampata `40..2048`). |
| `height` | `number` | Sì | Altezza mappa in tile 16×16 (clampata `20..256`). |
| `spawnX`, `spawnY` | `number` | Sì | Posizione iniziale del giocatore in pixel (`spawnY = floorY - 22`). |
| `solidRuns` | `Array<[tileId, count]>` | Sì | Griglia `width × height` in row-major (`ty * width + tx`) compressa RLE. |
| `customTiles` | `CustomTileJSON[]` | No | Definizioni delle tile con maschera 16×16 propria (`id` in `32..16383`) usate nelle griglie del livello. Omesso se vuoto. |
| `planeARuns`, `planeBRuns`, `fgRuns` | `Array<[tileId, count]>` | No | Griglie RLE posate a mano per Piano A (`layer 0`), Piano B (`layer 1`) e primo piano (`fgOverlay`), escluse le tile generate dai loop. Omesse se vuote. |
| `switchers` | `PlaneSwitcherJSON[]` | No | Cambi di strato A/B posati a mano (esclusi quelli automatici dei loop). Omesso se vuoto. |
| `loops` | `LoopPlacement[]` | Sì | Loop 360° dual-plane (`{ centerTx, bottomFloorTy, radiusTiles }`, raggio in `5..16`, classico `8`). |

---

## 2. Codifica RLE del Terreno (`solidRuns`), Tile Custom & Strati A/B

Il terreno è una griglia piatta di `width * height` tile 16×16 memorizzata come coppie `[tileId, count]` (id definiti in `TILE` in `web/src/engine/tiles.ts`):

- `0` = `TILE.EMPTY` (aria)
- `1` = `TILE.GRASS_FLAT` (superficie piatta solida, angolo segnalato)
- `2` = `TILE.DIRT_FULL` (riempimento solido, angolo segnalato)
- `3..4` = `TILE.SLOPE_45_UP`, `TILE.SLOPE_45_DOWN` (pendii `45°`: angolo `32` in salita, `224` in discesa)
- `5..8` = `TILE.SLOPE_26_UP_A/B`, `TILE.SLOPE_26_DOWN_A/B` (pendii `26,5°` 2:1: salita 2 tile, discesa 2 tile)
- `9..16` = `TILE.SLOPE_14_UP_1..4`, `TILE.SLOPE_14_DOWN_1..4` (pendii `14°` 4:1: salita 4 tile, discesa 4 tile)
- `17` = `TILE.PLATFORM_GRASS` (piattaforma one-way `top_only` attraversabile dal basso)
- `18` = `TILE.BRIDGE_LOG` (tronco ponte `top_only`)
- `19` = `TILE.CHECKERED_WALL` (muro solido a scacchi, angolo segnalato)
- `32..16383` = `TILE.DYNAMIC_START..TILE_BASE_MASK` (tile con maschera propria / curve / loop)

> **Esempio:** `[[0, 1200], [1, 60], [2, 240]]` codifica 1200 tile vuoti seguiti da 60 tile di prato e 240 di terra.

**Tile con maschera propria (`customTiles`).** Gli id da `32` (`TILE.DYNAMIC_START`) a `16383` (`0x3fff`) possono definire una tile 16×16 personalizzata (usata anche dai generatori di curve, quarter-pipe, half-pipe e rampe di lancio in `web/src/engine/terrainShapes.ts`):

- `id`: intero `32..16383`, univoco nel livello.
- `mask`: 64 cifre esadecimali (16 righe da 4 cifre, bit 15 = colonna `x=0`, bit 0 = `x=15`).
- `angle`: angolo byte SPG `0..255`.
- `kind` *(opzionale, default `'solid'`)*: `'solid'` (piena per tutti i sensori), `'top_only'` (solo dall'alto) oppure **`'lrb_only'`** (terzo tipo di solidità SPG: piena per sinistra, destra e soffitto, ignorata dai sensori verso il basso).
- `visual` *(opzionale, default `'loop_curve'`)*, `flagged` *(opzionale: angolo segnalato, chi tocca la tile usa il proprio angolo arrotondato a 90°; nell'editor è `∟ ANGOLO DRITTO` dello strumento Selezione)*, `hasGrassTop` *(opzionale)*.

**Tile capovolte.** I due bit alti dell'id capovolgono la tile: `0x4000` in orizzontale, `0x8000` in verticale, tutti e due
insieme in entrambi i versi; i 14 bit bassi sono la tile di base (`flipTileId` in `web/src/engine/tiles.ts`). La sagoma si
capovolge e l'angolo cambia come nella Sonic Physics Guide: in orizzontale `256 − a`, in verticale `128 − a`, in tutti e due
`128 + a`. Esempio: `3 | 0x8000` (`32771`) è una pendenza di 45° capovolta in verticale, cioè un soffitto in pendenza.
Il lato piatto di una tile capovolta in verticale non è un pavimento (chi ci atterra sopra prende l'angolo del soffitto):
va coperto con altro terreno. Le piattaforme attraversabili (`top_only`) si capovolgono solo in orizzontale: il bit
verticale non le cambia. Le tile `lrb_only` capovolgono maschera e angolo in entrambi i versi mantenendo la solidità `lrb_only`.

**Angolo segnalato.** I blocchi pieni (`GRASS_FLAT`, `DIRT_FULL`, `CHECKERED_WALL`) hanno l'angolo segnalato della SPG: chi li
tocca usa il proprio angolo arrotondato a 90°, quindi fanno da pavimento, da muro e da soffitto, e una parete o un soffitto
fatti di blocchi pieni si percorrono. Restano segnalati anche capovolti.

**Strati A/B e cambi di strato (`planeARuns`, `planeBRuns`, `fgRuns`, `switchers`).** Oltre al terreno comune (`solidRuns`), si possono posare tile a mano sul Piano A (`layer 0`), sul Piano B (`layer 1`) e sul livello in primo piano (`fgRuns`, disegnato sopra l'eroe sul Piano B), separati dalle tile dei loop. Ogni elemento di `switchers` è `{ x, y, w, h, targetLayerRight, targetLayerLeft, axis?, mode?, targetLayerDown?, targetLayerUp?, groundedOnly? }`: con `axis: 'x'` (default) cambia strato attraversando a destra/sinistra, con `axis: 'y'` salendo/scendendo, con `mode: 'set'` imposta sempre `targetLayerRight`.

---

## 3. Oggetti, Gimmick, Nemici & Boss

Tutti gli array opzionali possono essere omessi se vuoti:

- **Base**: `rings`, `springs` (`dir: 'up' | 'right' | 'up_right' | 'left' | 'up_left'`; un verso sconosciuto vale `up`, `color: 'red' | 'yellow'`), `dashPads`, `spikes`, `monitors` (`'ring' | 'shoes' | 'flame' | 'bubble' | 'lightning' | 'invincibility'`), `checkpoints`, `rocks`, `breakableWalls`, `giantRings` (max 1 attivo per livello).
- **Meccanici**: `bridges`, `movingPlatforms`, `collapsingLedges` (`{ x, y, width, style? }`: `x` centro, `y` piano; `style` facoltativo, `'cliff'` mensola di roccia della Zona che crolla tutta insieme, `'planks'` ponte di assi che cede un'asse da 16 px alla volta, assente = piastrella di serie; roccia e assi sono larghe al più 640 px, il ponte si arrotonda a assi intere; cedono 26 fotogrammi dopo che ci si sale e tornano dopo 5 secondi), `swingingPlatforms`, `speedTubes`, `bumpers`, `pushBlocks`, `airBubblers` (`{ x, y, timer? }`, con `timer` opzionale `0..119` per la fase iniziale delle bolle).
- **Biomi Zone 3–8**:
  - `conveyors`: `{ x, y, width, speed }`
  - `flameJets`: `{ x, y, period, activeFrames, height, timer, laser? }` (`laser: true` = barriera laser Orbital Fortress)
  - `iceSheets`: `{ x, y, width }`
  - `vines`: `{ pivotX, pivotY, length, maxAngle, speed, phase }`
  - `quicksands`: `{ x, y, width }`
  - `neonPlatforms`: `{ x, y, width, period, onFrames, timer }`
  - `gravityZones`: `{ x, width, scale }` (`0.3..0.9`)
- **Nemici (`enemies`)**: `{ startX, startY, vx, vy?, patrolRange, kind, phase?, cloakAlpha? }` con `kind` tra `'motobug' | 'buzzbomber' | 'chopper' | 'crabmeat' | 'coconuts' | 'newtron' | 'sol' | 'masher'`; `phase` (opzionale, default `0`) imposta la fase iniziale di oscillazione/salto; `cloakAlpha` (opzionale, `0..1`) imposta l'opacità mimetica iniziale dei Newtron (si disegna almeno a 0,35; poi in gioco cambia da sola: pieno quando l'eroe è a una schermata, mimetizzato quando se ne va).
- **Oggetti dei plugin** (facoltativi):
  - `pluginBadniks`: `{ kind, x, y, config? }`: nemici registrati con `registerBadnikPlugin`.
  - `pluginGimmicks`: `{ kind, x, y, config? }`: oggetti registrati con `registerGimmickPlugin`.
  - `kind` usa lettere minuscole, cifre, `-` e `_` (2–40 caratteri); `config` contiene solo numeri, al massimo 16 chiavi. Se il plugin non è registrato nel gioco che apre il livello, l'oggetto resta fermo e viene conservato al salvataggio.
- **Confini della camera (`cameraZones`, facoltativo)**: `{ x, y, w, h }` in pixel, `w` da 424 e `h` da 240 fino a 4096. Finché l'eroe è dentro il rettangolo, l'inquadratura non ne esce (vale la prima zona che lo contiene; i bordi si spostano di 8 px per frame). Un livello senza confini non scrive la chiave.
- **Pareti di fondo (`backWalls`, facoltativo)**: `{ x, y, w, h }` in pixel, allineati alle tile (multipli di 16, almeno 16, fino a 4096). La roccia della Zona, più scura, disegnata dietro il terreno e le decorazioni e senza collisione: regge le piattaforme, riempie le gallerie, fa da pilastro. Nell'editor (strumento «Parete») scende da sola fino al terreno sotto ogni colonna; si prende e si cancella dalla maniglia in alto a sinistra. Un livello senza pareti non scrive la chiave.
- **Scenografia (`scenery`)**: decorazioni visive del bioma (`palm`, `pillar`, `waterfall`, `chimney`, `lavafall`, `pine`, `crystal`, `ruin_arch`, `cactus`, `neon_sign`, `beacon`, ecc.).
- **Boss & Fine Atto**:
  - `boss`: `{ name, kind, homeX, homeY, arenaMinX, arenaMaxX, triggerX, maxHp, spikeCount, chainLinks?, dropSignpostOnDefeat }`
  - `capsule`: `{ x, y }` (Animal Capsule di fine Act 2)
  - `signpost`: `{ x, y, groundY?, hidden? }` (Signpost di fine Act 1)

---

## 4. Esempio Minimo Valido

```json
{
  "version": 1,
  "name": "MINI TEST",
  "zoneName": "EMERALD COAST",
  "actNumber": 1,
  "biome": "emerald",
  "theme": "morning",
  "width": 60,
  "height": 30,
  "spawnX": 64,
  "spawnY": 362,
  "solidRuns": [[0, 1440], [1, 60], [2, 300]],
  "loops": [],
  "rings": [{ "x": 160, "y": 356 }, { "x": 184, "y": 356 }],
  "springs": [],
  "dashPads": [],
  "spikes": [],
  "monitors": [],
  "checkpoints": [],
  "rocks": [],
  "breakableWalls": [],
  "bridges": [],
  "movingPlatforms": [],
  "enemies": [],
  "scenery": [],
  "signpost": { "x": 860, "y": 384 }
}
```

---

## 5. Condivisione tramite URL `#level=`

1. Serializza `SonicLevelJSON` in JSON compatto.
2. Comprimi i byte UTF-8 con `CompressionStream('deflate-raw')`.
3. Codifica in Base64URL (senza `=` finale) e appendi all'URL del gioco: `https://<host>/#level=<payload>`.

All'apertura del link, il motore decodifica automaticamente il livello e avvia la partita senza backend.
