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

## Milestone 3 — Level Editor v3 ("Sonic Studio") *(Prossima Fase)*
- Piazzamento e configurazione **Boss** (Eggmobile Wrecker, Eggmobile Poseidon, Giganorbi, HP, arena bloccata) e **Animal Capsule** direttamente dall'Editor.
- **Inspector proprietà oggetto selezionato**: direzione Dash Pad e molle, ampiezza/velocità piattaforme mobili, lunghezza ponti e **nome personalizzato del livello**.
- **Slot multipli di salvataggio custom** in `localStorage` con anteprima miniatura (oltre al singolo slot attuale).
- **Zone 3** (nuovo bioma, es. *Neon Casino* o *Volcano Foundry* con flipper/rampe/molle dedicate).

---

## Milestone 4 — Framework Modulare & Pubblicazione Web *(Pianificato — Fase Finale)*
- Separazione netta del core `engine/` (zero dipendenze DOM, 100% deterministico e riusabile come libreria) dai contenuti `game/`.
- Plugin API pulita per registrare nuovi Biomi, Badnik e Gimmick in file autonomi + specifica documentata `SonicLevelJSON`.
- Deploy web pubblico (GitHub Pages / Cloudflare / Netlify) per condividere livelli giocabili istantaneamente tramite URL `#level=...`.
