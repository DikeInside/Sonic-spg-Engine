# Sonic 3 & Knuckles — 1:1 SPG Engine (Web / TypeScript)

Un motore platformer 2D ad alta velocità ispirato fedelmente a **Sonic 3 & Knuckles** e **Sonic Mania**, costruito in **TypeScript + HTML5 Canvas (`424×240` widescreen Sega Mega Drive nativo) + Vite**, completo di **Level Editor visuale**, **Special Stage pseudo-3D**, **2 Zone (3 livelli)**, **Boss multi-fase con telecamera bloccata**, **colonne sonore FM 16-bit** e **28 test automatizzati di fisica SPG**.

---

## Avvio Rapido

Requisiti: **Node.js 18+** e **npm**.

```bash
cd web
npm install
npm run dev
```

Apri `http://localhost:5173/` nel browser.

### Test e Build di Produzione

```bash
cd web
npm test        # Esegue la suite completa Vitest (28/28 test fisica, boss, editor, share link)
npm run build   # Verifica TypeScript (tsc) + bundle Vite in web/dist/
```

---

## Caratteristiche Principali

### Motore Fisico 1:1 Sonic Physics Guide (SPG)
- **Simulation step fisso a 60 Hz** (`FIXED_DT = 1/60`) completamente deterministico.
- **4 modalità di collisione** (`FLOOR`, `RIGHT_WALL`, `CEILING`, `LEFT_WALL`) con sensori a height-map 16×16 e angoli a 256 step (`0..255`).
- **Giri della morte 360° dual-plane (Layer A / B)** con plane switcher anti-overlap e archi in primo piano.
- **Mosse classiche & Mania**:
  - **Spindash** (`Giù + Salto` ripetuto)
  - **Sonic Mania Drop Dash** (tieni `Salto` in aria e atterra)
  - **Sonic CD / Mania Super Peel-Out** (`Su + Salto` da fermo per 30 frame → scatto in piedi a `12.0 px/f`, `14.0` da Super Sonic)
  - **Insta-Shield** e **3 Scudi Elementali** (Flame Dash, Bubble Bounce + respirazione infinita sott'acqua, Lightning Double-Jump + magnete Ring)
- **Fisica subacquea autentica**: gravità/accelerazione dimezzate, Air Bubblers con bolle respirabili e animazione ufficiale di respiro (`30` frame), countdown bolle `5..1`, musica d'annegamento progressiva negli ultimi 10 secondi e animazione d'annegamento.

### Personaggi Giocabili & Super Sonic
- **Sonic & Tails (Duo)**: sidekick AI con input ritardato + recupero in volo + **Co-op Flight Carry** (premi `Su + Salto` in aria per farti portare in volo da Tails per 8 secondi con sprite ufficiali `spr_tails_fly_carry`, `spr_tails_tail_fly` e `spr_sonic_grab`; `Giù + Salto` per sganciarti).
- **Sonic (Solo)**: Drop Dash, Super Peel-Out, Insta-Shield, Scudi Elementali.
- **Tails**: Volo elicottero da 8 secondi con stanchezza progressiva ed elica offensiva contro i Badnik.
- **Knuckles**: Planata orizzontale, scivolata in atterraggio, arrampicata e wall-kick sui muri, sfondamento passivo dei muri rompibili.
- **Super Sonic**: raccogli almeno **3 Chaos Emerald** negli Special Stage e **≥ 50 Ring**, poi premi due volte `Salto` in aria per trasformarti.

### Zone, Livelli e Boss (con Telecamera Bloccata 1:1)
Tutti i livelli sono progettati su **3 percorsi verticali** (Alto / Medio / Basso) con loop 360°, ponti di tronchi a fisica cedevole, piattaforme crollanti, piattaforme a pendolo, S-Tube, Dash Pad 16-bit, Badnik (MotoBug, Crabmeat, Buzz Bomber, Chopper) e **massimo 1 Giant Ring segreto per livello**:
1. **Emerald Coast Zone — Act 1** *(Mattina)*: costa con palme, cascate con sbocco in roccia, 2 loop 360° → Boss multi-fase **EGGMOBILE WRECKER** (palla demolitrice a catena + Fase 2 infuriata a ≤ 50% HP) → Signpost.
2. **Emerald Coast Zone — Act 2** *(Tramonto + Laguna Subacquea)*: percorso aereo al tramonto, ponti sul canyon, laguna sommersa con Air Bubbler → Boss **GIGANORBI MK.II** → Animal Capsule.
3. **Hydro Ruins Zone — Act 1** *(Zone 2 — Tempio di Giada Sommerso)*: muratura di giada scolpita con cornice dorata, colonne totem, parallax stellato con torri neon e lago riflettente, acquedotto superiore e cisterna sommersa → Boss **EGGMOBILE HYDRO-MK.II** (8 HP, catena 5 maglie) → Animal Capsule.

Durante ogni boss la telecamera scivola dolcemente e si **blocca esattamente su 1 schermata (`424×240`)**, allineando i limiti fisici dell'arena ai bordi dello schermo come nei giochi originali Mega Drive.

### Special Stage ("Emerald Rush")
- Accessibile entrando nel **Giant Ring** nascosto di un livello.
- Corsa pseudo-3D su pista a scacchi **curva** sopra lo sfondo ufficiale 16-bit con **sprite di schiena dedicati** per Sonic, Tails e Knuckles (`spr_*_back`).
- **3 livelli di velocità progressiva (MACH 1 → 2 → 3)**, durata **38s**, obiettivo **35 Ring**, e **8 ondate coreografate** con muri di bombe da saltare, archi di Ring aerei, **Sfere Blu (+3 Ring)**, **Bumper** rimbalzanti e **Boost Pad (+2 Ring)**.

### Level Editor Visuale Integrato (`F2`)
- **4 tab organizzate**: `TERRENO` (prato, terra, **Box Fill rettangolare**, isole sospese, pendenze 26°/45°, stampa Loop 360°, gomma), `GIMMICK` (Dash Pad, molle, ponti, crollo, pendolo, S-Tube, bolle), `NEMICI`, `OGGETTI` (Ring, Giant Ring max 1, Monitor ciclabile, muri rompibili, rocce, spine, Starpost, palme, colonne tempio, cascate, Spawn).
- **Guardia anti-interramento e smart floor-snap** con anteprima ghost sprite sotto il cursore.
- **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`), **Minimappa interattiva**, cambio **Bioma (`EMERALD` / `RUINS`)**, **Tema (`MATTINA` / `TRAMONTO`)**, **Acqua ON/OFF**, **Resize larghezza (`180 / 260 / 340` tile)** e **Playtest istantaneo (`F5`)**.
- **Condivisione & Persistenza**: salvataggio locale, Export/Import `.sonic.json` (con compressione RLE del terreno) e pulsante **`🔗 LINK`** che comprime il livello in `#level=...` (`deflate-raw` + base64url) caricabile direttamente aprendo l'URL!

### Menu, Audio 16-bit & Extra
- Intro cinematografica 16-bit + Title Screen con emblema alato pixel-art.
- **Data Select a 5 slot** (`ACT 1`, `ACT 2`, `RUINS`, `EDITOR/CUSTOM`, `OPTIONS`) con bacheca 7 Chaos Emerald e record migliori.
- **Opzioni persistenti**: Volume Musica/SFX, Drop Dash ON/OFF, Peel-Out ON/OFF, **Time Attack Ghost Replay** traslucido, filtro **CRT Scanlines**, **Aspect Ratio `4:3` Genesis / `16:9` Wide**, **Debug SPG HUD (`F1`)**.
- Colonne sonore originali in sintesi FM 16-bit in `assets/music/` + SFX autentici in `assets/orbinaut_audio/`.

---

## Comandi

| Azione | Tastiera | Gamepad |
|---|---|---|
| Muovi / Sterza / Accovacciati / Guarda su | `Frecce` o `W A S D` | D-Pad / Stick SX |
| Salto / Spindash / Drop Dash / Volo / Planata / Scudi | `Spazio` / `Z` / `X` | A / B |
| Super Peel-Out (Sonic, da fermo) | `Su` + `Salto` (tieni `Su` 0.5s, rilascia) | Su + A |
| Tails Co-op Carry (Duo Sonic & Tails, in aria) | `Su` + `Salto` (rilascio: `Giù` + `Salto`) | Su + A |
| Trasformazione Super Sonic (≥ 3 Smeraldi, ≥ 50 Ring) | `Salto` due volte in aria | A × 2 in aria |
| Pausa / Conferma Menu | `Esc` / `P` / `Enter` | Start |
| Respawn rapido | `R` | — |
| Toggle Debug SPG (sensori, hitbox, stato) | `F1` | — |
| Apri / Chiudi Level Editor | `F2` | — |
| Playtest immediato (nell'Editor) | `F5` | — |
| Muta / Riattiva Musica | `M` | — |

---

## Struttura del Repository

```text
.
├── web/                        # Motore Web principale (TypeScript + Vite + Vitest)
│   ├── index.html              # Viewport 424x240, stili CRT/4:3 e barra Editor
│   ├── src/
│   │   ├── main.ts             # Game loop 60Hz, menu, audio routing, #level= loader
│   │   ├── engine/
│   │   │   ├── constants.ts    # Costanti fisiche SPG 1:1
│   │   │   ├── tiles.ts        # Height-map 16x16, angoli 0..255 e maschere loop
│   │   │   ├── terrain.ts      # Sensori dual-plane A/B + stampLoop 360°
│   │   │   ├── player.ts       # Fisica Sonic/Tails/Knuckles, Peel-Out, Drop Dash, Acqua
│   │   │   ├── sidekick.ts     # AI Tails Sidekick + Co-op Flight Carry
│   │   │   ├── animator.ts     # Macchina a stati animazioni multi-personaggio
│   │   │   └── camera.ts       # Camera Box Mania + Boss 1-screen Arena Lock
│   │   ├── game/
│   │   │   ├── objects.ts      # Ring, Molle, Dash Pad, Monitor, Ponti, Badnik, Boss, Capsule
│   │   │   ├── levelEmeraldCoast.ts      # Zone 1 Act 1
│   │   │   ├── levelEmeraldCoastAct2.ts  # Zone 1 Act 2 (Tramonto + Laguna)
│   │   │   ├── levelHydroRuins.ts        # Zone 2 Hydro Ruins (Tempio Sommerso)
│   │   │   ├── specialStage.ts           # Special Stage pseudo-3D ("Emerald Rush")
│   │   │   ├── editor.ts                 # Level Editor visuale completo
│   │   │   ├── levelSerializer.ts        # Serializzazione portabile SonicLevelJSON + RLE
│   │   │   ├── levelShare.ts             # Compressione URL #level=, Box Fill, Map Resize
│   │   │   ├── ghost.ts                  # Time Attack Ghost Recorder & Playback
│   │   │   ├── audio.ts                  # Gestore musica FM, SFX e Speed Shoes pitch
│   │   │   └── input.ts                  # Tastiera + Gamepad API
│   │   └── gfx/
│   │       ├── pixelAtlas.ts   # Loader atlas da assets/orbinaut/manifest.json
│   │       └── renderer.ts     # Renderer 16-bit pixel-art (Emerald & Hydro Ruins, HUD, Intro)
│   └── tests/
│       └── physics.test.ts     # 28 test unitari e di integrazione (Vitest)
├── assets/
│   ├── orbinaut/               # Sprite 16-bit + manifest.json (personaggi, biomi, boss, UI)
│   ├── orbinaut_audio/         # Effetti sonori 16-bit (WAV/OGG)
│   └── music/                  # Colonne sonore originali in sintesi FM 16-bit
├── src/ & tests/ & Makefile    # Prototipo nativo storico in C/Raylib
└── references/                 # Specifiche SPG e riferimenti di design
```

---

## Note sugli Asset e Licenza

- Gli sprite e gli effetti sonori in `assets/orbinaut/` e `assets/orbinaut_audio/` includono asset open-source di **Orbinaut Framework** insieme a sprite pixel-art 16-bit e colonne sonore FM originali create ad hoc per questo progetto (Eggmobile, Wrecking Ball, Dash Pad, emblema titolo, palme EHZ, sprite posteriori Special Stage, colonne/pietre Hydro Ruins, tracce `*_fm.wav`).
- Questo progetto è un fan-engine / prototipo educativo non commerciale; Sonic the Hedgehog e i relativi personaggi appartengono a SEGA.
