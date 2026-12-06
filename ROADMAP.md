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
- Obiettivo della campagna: **8 Zone**, ognuna con un bioma proprio (3 su 8 completate).

---

## Milestone 4 — Framework Modulare & Pubblicazione Web *(Pianificato — Fase Finale)*
- Separazione netta del core `engine/` (zero dipendenze DOM, 100% deterministico e riusabile come libreria) dai contenuti `game/`.
- Plugin API pulita per registrare nuovi Biomi, Badnik e Gimmick in file autonomi + specifica documentata `SonicLevelJSON`.
- Deploy web pubblico (GitHub Pages / Cloudflare / Netlify) per condividere livelli giocabili istantaneamente tramite URL `#level=...`.
