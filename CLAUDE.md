@AGENTS.md

## Ripresa del 31 dicembre 2026

Il riferimento è la [Milestone 7](ROADMAP.md#milestone-7--zone-vive-e-level-design-in-corso-ripresa-il-24122026-con-un-modo-nuovo-di-disegnare-luoghi-non-corridoi). I due livelli seguenti restano fra le prove. La campagna è invariata.

- **Baia degli Aquiloni** (Codex, `ac8828a`). Nell'editor scegli TEMPLATE → LIVELLI DI PROVA → BAIA DEGLI AQUILONI (PROVA). F5 avvia, F2 torna alla modifica, SALVA crea uno slot per la copia. [Mappa](https://dikeinside.github.io/Sonic-spg-Engine/map.html?act=demo:kite-bay) · [sorgente](web/src/game/levelKiteBay.ts) · [prove](web/tests/kiteBay.test.ts). Provare prima lasciandosi trasportare, poi saltando ai rombi di anelli (colonne 59 e 345) e infine saltando prima delle maniglie per scendere. L'obiettivo è capire se i bivi si leggono alla prima partita. I tre tragitti si distinguono alle colonne 90 e 389.
- **Emerald Coast a blocchi** (terreno `d263277`, correzioni `d10d921`). [Mappa](https://dikeinside.github.io/Sonic-spg-Engine/map.html?act=demo:coast-blocks) · [tavolo](docs/TAVOLO_CAPO.md). È l'Act intero da giudicare. Il Capo scavato V3 rimane per confronto. Verificare in particolare la caduta dal pontile a (388,47) e le molle 103, 258, 432 e 564. Aspettare il giudizio del proprietario prima di trasferire un prototipo in campagna.
- **Salvataggi e menu** (`afdaf4a`, `615a3ad`). Solo Nuova partita e Continua impostano `adventure`. Conservare questa informazione al riavvio e al cambio di Act. Un record valido da Scegli livello non autorizza a scrivere su Continua. La prima voce di Livelli di prova deve partire anche con Invio immediato. Vedi anche le [verifiche del 25 dicembre](ROADMAP.md#verifiche-tecniche-del-25-dicembre-2026).

Per ripetere le verifiche mirate, eseguire questi comandi da `web/` con Node 26 e le dipendenze installate.

```bash
npx vitest run tests/kiteBay.test.ts tests/coastBlocks.test.ts tests/menuPages.test.ts tests/runRecords.test.ts
npm run build
```

Per il controllo nel browser usare un profilo temporaneo. Preparare una partita avanzata, rigiocare il primo e l'ultimo Act da Scegli livello e controllare che Continua sia invariato. Controllare anche il caso opposto completando un Act di Avventura.
