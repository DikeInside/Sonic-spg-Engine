# Plugin: nemici e gimmick

Un plugin aggiunge al gioco un nemico (badnik) o un oggetto (gimmick) senza toccare il motore.
L'API è in [web/src/game/plugins.ts](../web/src/game/plugins.ts); i plugin di serie si registrano in
[web/src/game/builtinPlugins.ts](../web/src/game/builtinPlugins.ts), da `registerBuiltinPlugins()`, all'avvio,
prima che si carichi un livello. L'API ha anche i plugin di bioma e di musica (vedi
[Biomi e musiche](#biomi-e-musiche)).

Un badnik o un gimmick registrato è collegato a tutto il gioco:

- si aggiorna a ogni frame, dopo il movimento dell'eroe (`step`);
- si disegna (`draw`; se manca, il gioco mostra un segnaposto);
- compare nelle schede NEMICI e GIMMICK dell'editor, con i parametri regolabili nell'Inspector;
- si salva nei livelli, nei link condivisi e nei file esportati, e passa dalla validazione dei livelli condivisi.

Un livello che usa un plugin non registrato si carica lo stesso: quegli oggetti restano fermi, l'editor li
mostra come segnaposto e il salvataggio li conserva. Se `step` lancia un errore, l'oggetto viene fermato
(il badnik sparisce) e l'errore compare una sola volta nella console: il resto del livello continua.

## Nomi

`kind` (badnik e gimmick) e `id` (biomi) usano da 2 a 40 caratteri fra lettere minuscole, cifre, `-` e `_`.
Registrare di nuovo lo stesso nome sostituisce il plugin precedente.

## Badnik

```ts
registerBadnikPlugin({
  kind, label, hitboxRadius,
  create(x, y, config) { return { x, y, vx: 0, vy: 0, alive: true, data: {} }; },
  step(inst, ctx) { /* muove inst.x, inst.y; può ferire, dare punti, sparare */ },
  draw(ctx, inst, screenX, screenY, tick) { /* origine al centro dell'oggetto */ },
  // facoltativi: description, biome, placement, config, mirror, onRespawn
});
```

| Campo | Significato |
| --- | --- |
| `hitboxRadius` | Raggio di contatto in px (minimo 4). |
| `placement` | `'ground'` (predefinito): l'editor lo appoggia sul pavimento, con il centro a `hitboxRadius` sopra il suolo. `'air'`: resta dove si clicca. |
| `biome` | Bioma per cui è pensato, mostrato nel suggerimento dell'editor. Il nemico si può usare ovunque. |
| `description` | Suggerimento sul pulsante dell'editor. |
| `config` | Parametri regolabili (vedi sotto), passati a `create`. |

Regole di contatto, uguali a quelle dei badnik classici:

- l'eroe che arriva in attacco (salto, rotolata, spindash) lo distrugge, con i punti della combo e il rimbalzo;
  anche Tails in volo (da sotto) e la spalla in attacco lo abbattono; il Tails del secondo giocatore lo tocca con le
  stesse regole dell'eroe;
- l'eroe che lo tocca senza attaccare viene ferito;
- `inst.intangible = true` (sepolto, nascosto, in ricrescita): non tocca e non si fa toccare;
- `inst.armored = true` (punte fuori, metallo rovente): ferisce anche chi attacca; invincibilità e Super lo battono;
- `inst.alive = false` lo toglie dal livello (lo può fare anche `step`).

Il contesto di `step` contiene `player` (l'eroe), `players` (chi si può ferire: l'eroe e, se lo guida il secondo
giocatore, Tails), `terrain`, `tick` e tre funzioni:

- `damagePlayer(sourceX, isSpike?, target?)`: ferisce l'eroe come un nemico (o come una punta), o chi è `target` fra i
  `players`. Un nemico con un'arma sua (una frusta, un raggio) la prova su ognuno dei `players`;
- `awardScore(points, x, y)`: dà punti, con la scritta sul posto;
- `spawnProjectile(p)`: spara un colpo nemico con posizione, velocità, `gravity`, `life` (frame, predefinito 120),
  `radius` (predefinito 6), `breakOnFloor` e un aspetto `skin` fra
  `icicle snowball seed thorn sand scarab neon spark mine missile glyph laser shard`.

Inoltre `playSound(nome)` e `signal(canale)` (vedi i [suoni](#suoni) e i [collegamenti](#collegamenti-fra-oggetti)).

## Gimmick

```ts
registerGimmickPlugin({
  kind, label,
  create(x, y, config) { return { x, y, data: {} }; },
  step(inst, ctx) { /* ctx: player, terrain, tick, sidekick, playSound, signal, setSignal */ },
  draw(ctx, inst, screenX, screenY, tick, biome) {},
  // facoltativi: description, biome, placement, size, editorBox, config, layer, mirror, onRespawn
});
```

- **Bioma del livello.** `draw` (e `drawFront`) di nemici e gimmick riceve per ultimo il bioma del livello: uno di
  serie o l'id di un plugin di bioma. Serve a chi vuole un aspetto per bioma: la molla di serie in 8 direzioni prende
  corpo e spirale delle molle del bioma (`springLook(biome)` in `gfx/springArt.ts`).

- **Tails.** `ctx.sidekick` è Tails, se c'è nel livello. Di solito lo guida il computer, che lo fa seguire l'eroe; se
  `ctx.sidekick.secondPlayer` è vero lo guida il secondo giocatore (secondo gamepad o tastiera in due), e un gimmick che di solito lascia
  stare Tails può trattarlo come l'eroe, come fa l'Aquilone.

- **Piano solido.** Se in `step` si imposta `inst.solid = { halfW, topY, dx?, dy? }`, il gimmick è una piattaforma
  centrata su `inst.x`, larga `2 × halfW`, con il piano alla y del mondo `topY` (dove poggiano i piedi):
  eroe e Tails ci si appoggiano e, se il piano si sposta di `dx`/`dy` in quel frame, vengono portati con lui.
  Limiti: larghezza fino a 512 px, spostamento fino a 32 px per frame. `dx` e `dy` valgono un frame solo:
  vanno riscritti a ogni `step`. `null` = non solido. Il gioco scrive in `inst.carrying` quanti personaggi
  stavano sopra nel frame precedente.
- **Solido a scatola.** `inst.solidBox = { halfW, halfH, cx?, cy?, dx?, dy? }` fa del gimmick un blocco pieno su
  tutti i lati: sopra ci si appoggia (e si viene portati se la scatola si sposta di `dx`/`dy` in quel frame), sotto si
  sbatte la testa salendo, ai lati ci si ferma e si spinge. Da che parte si esce lo decide dove stava il personaggio nel
  frame prima, così anche una scatola sottile non si attraversa a 16 px per frame. Una scatola che **si muove** e
  schiaccia un personaggio (scendendo su chi sta a terra, o spingendolo di lato contro un muro del terreno) lo fa
  morire, come nei giochi classici: per questo `dx`/`dy` vanno scritti a ogni `step` in cui la scatola si sposta. Il
  centro è `(cx, cy)`, di serie il punto dell'oggetto; mezze misure fino a 256 px, spostamento fino a 32 px per frame.
  Si può usare insieme a `solid` (il piano conta per primo). `null` = niente scatola (una porta aperta).
- **Livello di disegno.** `layer: 'front'` disegna il gimmick davanti all'eroe (una grata, una cascata); di serie
  `'behind'`, dietro l'eroe e prima dei nemici. Un gimmick che avvolge l'eroe può dividere il disegno in due: `draw`
  per la parte dietro e `drawFront(ctx, inst, sx, sy, tick)` per quella davanti, disegnata dopo l'eroe (il cavatappi
  di serie disegna così i tratti di rotaia che gli passano davanti).
- **Giro dell'eroe.** `player.rollAngle` (radianti) fa girare il disegno dell'eroe attorno all'asse orizzontale dello
  schermo per il passo in corso: 0 in piedi, a un quarto di giro visto da sopra, a mezzo giro capovolto, a tre quarti
  visto da sotto. Chi cammina o corre ha i suoi disegni ([heroRollArt.ts](../web/src/gfx/heroRollArt.ts)); le altre
  pose si schiacciano in verticale e si capovolgono. Si azzera a ogni passo, quindi va scritto a ogni `step`; la palla non cambia.
- **Rinascita.** `onRespawn(inst, ctx)` è chiamata quando l'eroe rinasce a un segnapunti, per rimettere il gimmick
  com'era (una porta richiusa, una piattaforma al punto di partenza). `ctx` ha `tick` e `setSignal`; i canali
  cambiati qui valgono subito. Anche i badnik hanno `onRespawn`, chiamata pure per quelli già battuti
  (`alive = false`): può rimetterli in vita. Un `onRespawn` che va in errore spegne il plugin in quel livello, come
  `step`.
- **Eroe appeso a un oggetto.** `player.hangFromObject()` lo prende (niente fisica né comandi, come con
  `objectControl`, e la posa di chi si tiene: `objectHang`); se Tails lo portava, lo lascia. Restituisce `false`, e non
  lo prende, mentre l'eroe sale su un bordo o si trasforma in Super. Mentre è appeso il gimmick
  lo sposta scrivendo `x`/`y` e legge `player.objectJumpPressed`, vero nel frame in cui si preme Salto.
  `player.releaseFromObject(xsp, ysp, jump)` lo lascia con quella velocità, in palla se `jump`. Va lasciato anche quando
  `objectHang` torna falso da solo (colpito, morto, rinato). Se il gimmick va in errore, il motore lascia chi teneva
  (`objectHolder`).
- **Chi è tenuto non si fa male.** Con `inst.shieldsHeld = true` chi il gimmick tiene (preso con `objectControl` o
  `hangFromObject` nel suo `step`) non viene ferito da nemici, colpi e pericoli finché resta tenuto; i colpi che lo
  toccano rimbalzano via e i nemici che tocca in palla si abbattono come sempre. Lo usa il tubo di vetro.
- **Disegno largo.** Un gimmick che si allontana dal suo punto (un aquilone in volo) scrive in `inst.drawSpan`
  `{ minX, maxX }`, la fascia in x che il disegno copre: il gioco lo salta solo quando tutta la fascia è fuori schermo.
- **Riquadro nell'editor.** `size` è la mezza misura del riquadro di selezione (predefinita 16).
  Per oggetti larghi o alti si usa `editorBox(config)`, che restituisce `{ left, top, right, bottom }`
  in px rispetto al punto d'appoggio (ogni bordo al massimo 256).
- `placement` vale come per i badnik: `'ground'` mette la base dell'oggetto sul pavimento.
- **Specchiatura nell'editor.** Quando si posa un blocco specchiato, `mirror(config, axis)` (gimmick e badnik) dice come
  cambia l'oggetto: riceve i parametri completi e l'asse, `'h'` (destra e sinistra) o `'v'` (sopra e sotto), e
  restituisce `{ config?, dx?, dy? }`: i soli parametri che cambiano, e di quanto spostarlo in px dal punto specchiato
  se non è centrato lì. `null` = così girato non funziona, e il blocco si posa senza. Esempio, un ventilatore con un verso:
  `mirror: (c, axis) => axis === 'h' ? { config: { dir: 1 - c.dir } } : null`. Senza `mirror` l'oggetto si sposta e basta;
  sottosopra restano solo quelli con `placement: 'air'`.

## Suoni

`ctx.playSound(nome)`, per gimmick e badnik, con un nome fra:

- `spring dash_pad bumper push break_ledge flame_jet projectile`: passano come gli eventi degli oggetti del gioco
  (`break_ledge` fa anche tremare lo schermo);
- `ring checkpoint wall_break explosion splash land grab jump roll skid menu_move menu_confirm warp_enter warp_exit
  bubble_bounce lightning_jump boss_hit tally_tick`: solo il suono, senza effetti sul gioco (`checkpoint` non salva,
  `boss_hit` non tocca il boss).

Un nome fuori elenco viene ignorato. Al massimo 32 suoni nuovi per frame.

## Collegamenti fra oggetti

Un interruttore apre una porta, una leva ferma una piattaforma: gli oggetti si parlano su **canali** numerati da 0 a
255, accesi o spenti.

- `ctx.setSignal(canale, acceso)` (gimmick): accende o spegne un canale; resta così finché qualcuno non lo cambia.
- `ctx.signal(canale)` (gimmick e badnik): lo stato del canale **com'era alla fine del frame precedente**. Così chi
  ascolta vede lo stesso valore qualunque sia l'ordine degli oggetti nel livello; la risposta arriva un frame dopo.
- All'inizio dell'Act tutti i canali sono spenti; alla rinascita restano come sono, a meno che un `onRespawn` non li
  rimetta.
- Se un plugin ha un parametro `channel` nel `config`, l'editor disegna una linea tratteggiata gialla fra gli oggetti
  che usano lo stesso canale, con la scritta `C` e il numero.

```ts
// interruttore: acceso per sempre quando l'eroe ci sale sopra
step(g, ctx) {
  g.solid = { halfW: 16, topY: g.y - 8 };
  if ((g.carrying ?? 0) > 0) ctx.setSignal?.(g.data.channel, true);
}
// porta: una scatola piena che sparisce quando il canale è acceso
step(g, ctx) {
  g.solidBox = ctx.signal?.(g.data.channel) ? null : { halfW: 8, halfH: 48, cx: g.x, cy: g.y - 48 };
}
```

## Parametri (`config`)

Ogni campo è `{ key, label, default, min, max, step? }`. L'editor mostra `label` nell'Inspector; il valore
viene arrotondato al passo (contando da `min`) e tenuto fra `min` e `max`. Un parametro mancante prende
`default`. Nel livello si salvano solo numeri, al massimo 16 chiavi per oggetto.

## Nel file del livello

Gli oggetti dei plugin stanno in due elenchi facoltativi del formato
[SonicLevelJSON](SONIC_LEVEL_JSON.md):

```json
{
  "pluginBadniks": [
    { "kind": "strobe-drone", "x": 1480, "y": 312, "config": { "patrol": 128, "reload": 75 } }
  ],
  "pluginGimmicks": [
    { "kind": "sand-skiff", "x": 2240, "y": 400, "config": { "distance": 512, "dir": 0 } }
  ]
}
```

`x` e `y` sono in pixel del mondo; `config` si può omettere.

## Biomi e musiche

```ts
import { registerBiomePlugin, registerMusicPlugin } from './game/plugins';
import { BIOME_STYLE } from './gfx/biomeStyle';

registerMusicPlugin({ id: 'moon-theme', url: 'music/moon_theme.ogg', loopStart: 6.4 });
registerBiomePlugin({
  id: 'lava-moon',
  label: 'Luna di lava',
  base: 'foundry', // cielo, parallasse, meteo, scenografie e acqua di Volcano Foundry
  style: { ...BIOME_STYLE.fortress, loopEdge: [255, 120, 40] }, // terreno, ponti, piattaforme, blocchi
  zoneName: 'LAVA MOON',
  defaultMusic: 'moon-theme', // oppure una traccia di serie, per esempio 'neon'
  springs: 'fortress', // le molle con la base a strisce di Orbital Fortress
});
```

| Campo | Effetto |
| --- | --- |
| `style` | Terreno, ponti, piattaforme, catene, muri da rompere, blocchi: nel gioco e nelle anteprime dell'editor. I nomi sono quelli delle immagini del gioco (si possono riusare quelle degli altri biomi). |
| `base` | Bioma di serie da cui viene quello che il plugin non porta: cielo, meteo, acqua, scenografie, nemici, respingenti, sbuffi (di serie `emerald`). |
| `springs` | Le molle (classiche e in 8 direzioni): il disegno di un bioma di serie; senza, quello del `base`. |
| `images` | Immagini proprie, per nome (vedi sotto): un nome di `style`, del cielo o delle molle che è una chiave di `images` usa quella. |
| `sky` | Cielo proprio, con colori e fasce (vedi sotto); senza, cielo e parallasse del `base`. |
| `weather` | Meteo proprio, o quello di un altro bioma di serie (vedi sotto); senza, quello del `base`. |
| `water` | Acqua propria, o quella di un altro bioma di serie (vedi sotto); senza, quella del `base`. |
| `scenery` | Scenografie del gioco ridisegnate, per tipo (vedi sotto); le altre restano di serie. |
| `badniks` | Nemici del gioco ridisegnati, per tipo, coi loro colpi (vedi sotto); gli altri restano di serie. |
| `bumper` | Respingenti propri: `'immagine'` o `{ image, hit?, frameTicks?, label? }`, col punto d'appoggio al centro. `hit` si vede per 16 tick dopo un colpo, 4 per fotogramma. Il contatto non cambia: quelli di serie sono larghi circa 28 px. |
| `dust` | Colori degli sbuffi quando l'eroe atterra o frena, usati a turno: `['#9cf438', '#28b030']`. |
| `springImages` | Molle proprie, per direzione e colore (vedi sotto); quelle che mancano col disegno di `springs`. |
| `zoneName` | Nome della Zona che il livello prende passando al bioma nell'editor (di serie `label`). |
| `defaultMusic` | Una traccia di serie (non una fanfara come `act_clear`) o l'id di una musica registrata con `registerMusicPlugin`; senza, la musica del `base`. |

- Nell'editor il pulsante del bioma, dopo gli 8 di serie, propone i biomi dei plugin registrati, con «✦» davanti.
- Il livello salva l'`id` del bioma. Se lo si apre dove il plugin non è registrato, si gioca con l'aspetto di Emerald
  e l'editor scrive «PLUGIN MANCANTE», ma l'`id` resta e torna a valere quando il plugin c'è. Un `biome` che non ha la
  forma di un id (2–40 lettere minuscole, cifre, `-` o `_`) diventa `emerald`.
- Un plugin con l'id di un bioma di serie (per esempio `ice`) non ne cambia lo stile e non compare nell'editor.

### Immagini e cielo propri

Un bioma può portare le sue immagini invece di riusare quelle del gioco, e un cielo suo invece di quello del `base`:

```ts
registerBiomePlugin({
  id: 'lava-moon',
  label: 'Luna di lava',
  base: 'foundry', // meteo, acqua e scenografie restano di Volcano Foundry
  style: { ...BIOME_STYLE.fortress, stoneTex: 'rock', movingPlatform: 'raft' },
  images: {
    rock: { url: 'moon/rock.png' }, // la roccia del terreno: un quadrato di 128×128 che si ripete
    raft: { url: 'moon/raft.png', xorigin: 32, yorigin: 8 },
    hills: { canvas: drawHills() }, // una tela disegnata dal plugin
    spring: { url: 'moon/spring.png', xorigin: 16, yorigin: 24, frames: 10 },
  },
  sky: {
    colors: ['#0a0418', '#3a1030', '#a03a20'], // dall'alto in basso
    layers: [{ image: 'hills', y: 120, speed: 0.25, speedY: 0.05 }], // dalla più lontana
    night: { colors: ['#020108', '#200818'] }, // l'Act 2
  },
  springImages: { v: { red: 'spring' } },
});
```

- **`images`**: ogni immagine ha un `url` (un file del sito, oppure un indirizzo completo `https:` o `data:`) o una
  `canvas`; `xorigin` e `yorigin` sono il punto d'appoggio, `frames` i fotogrammi messi uno accanto all'altro. Il
  gioco le carica la prima volta che disegna il bioma, con un nome tutto suo (`biome:<id>/<nome>`): non coprono mai
  le immagini del gioco. Finché un file non è arrivato il terreno usa i colori di riserva dello stile (`fallback`) e
  il cielo salta la fascia. Un nome di `style` che non è in `images` resta un'immagine del gioco.
- **`sky`**: `colors` è la sfumatura dall'alto in basso (un colore solo: tinta unita); ogni fascia di `layers` è
  un'immagine ripetuta in orizzontale, col bordo alto alla riga `y` dello schermo, che scorre con la camera di
  `speed` (0 ferma, 1 come il terreno), sale e scende di `speedY` e scorre da sola di `drift` px per fotogramma,
  come le nuvole. `night` è il cielo dell'Act 2; senza, anche l'Act 2 usa quello del giorno.
- **`springImages`**: per direzione (`v` in su, `d` in diagonale, `h` di lato) e colore (`red`, `yellow`), il nome
  di un'immagine con 10 fotogrammi: 0 a riposo, 1, 2 e 9 schiacciata, da 3 a 8 distesa. Il riquadro è quello delle molle
  di [springArt.ts](../web/src/gfx/springArt.ts) (`SPRING_FRAME`).
- `registerBiomePlugin` rifiuta un'immagine senza file né tela, un `frames` che non è un numero intero da 1, un cielo
  senza colori e un nome di cielo, di meteo, di acqua, di scenografia, di nemico, di respingente o di molla che non è in `images`.

### Meteo proprio

`weather` è il nome di un bioma di serie (`weather: 'ice'` è la neve di Frost Glacier) oppure un meteo descritto con dei
numeri, che il gioco disegna davanti al mondo e sotto l'HUD:

```ts
weather: {
  layers: [
    { count: 70, colors: ['rgba(190, 215, 255, 0.55)'], size: [1, 7], fall: 6, wind: -1.4 }, // pioggia
    { count: 14, colors: ['rgba(255, 255, 255, 0.6)'], size: [2, 2], fall: -0.7, sway: 5, where: 'water' }, // bolle
  ],
  tint: ['rgba(10, 16, 50, 0.34)', 'rgba(10, 20, 50, 0.16)'], // aria scura, dall'alto in basso
  flash: { color: 'rgba(230, 240, 255, 0.35)', every: 400 }, // un lampo, in media ogni 6–7 secondi
  night: { layers: [{ count: 20, image: 'leaf', fall: 0.9, wind: -0.8, sway: 14 }] }, // l'Act 2
},
```

- **`layers`** (al massimo 8): fasce di particelle, da 1 a 120 ciascuna. `fall` e `wind` sono px per fotogramma verso il
  basso e verso destra (negativi: in su e a sinistra), `sway` l'ondeggiare a destra e a sinistra, `speed` quanto scorrono
  con la camera (0 ferme sullo schermo, 1 come il terreno; di serie 0.35). Ogni particella va a un passo un po' suo.
  Sono rettangoli di `size` px coi `colors` a turno, oppure un'`image` di `images`, un fotogramma ogni `frameTicks`.
- **`where`**: nei livelli con l'acqua le particelle stanno sopra la superficie (`air`, di serie), sotto (`water`) o
  dappertutto (`everywhere`).
- **`tint`**: un velo di colore trasparente su tutto il mondo. **`flash`**: un lampo ogni `every` fotogrammi circa
  (almeno 120), lungo `ticks` (di serie 4, al massimo 12); con «riduci lampi» non si vede.
- `night` è il meteo dell'Act 2; senza, vale quello del giorno. `weather: {}` è il sereno.
- Con `weather` spariscono il meteo del `base` e le sue particelle lontane nello sfondo. L'editor non disegna il meteo,
  come per i biomi di serie.

### Acqua propria

`water` è il nome di un bioma di serie (`water: 'ruins'` è l'acqua di Hydro Ruins) oppure i colori dell'acqua:

```ts
water: {
  color: 'rgba(60, 110, 20, 0.45)', // il velo davanti al mondo: sempre trasparente, se no copre l'eroe
  rays: 'rgba(220, 255, 120, 0.07)', // i fasci di luce; senza, niente fasci
  foam: '#c8f060', // tinta di cresta, schizzi e scia di chi corre sull'acqua (di serie bianchi)
  night: { color: 'rgba(20, 40, 10, 0.6)', foam: '#80a040' }, // l'Act 2
},
```

- **`surface`**: al posto della cresta del gioco un'immagine di `images`, ripetuta in orizzontale, col punto d'appoggio
  `yorigin` al pelo dell'acqua e un fotogramma ogni `surfaceTicks` (di serie 6). `foam` non la tinge.
- `foam` è un colore `#rrggbb`: il bianco degli sprite diventa quel colore, i grigi le sue ombre. Tinge anche le cascate.
- Cambia solo il disegno: nuoto, aria, bolle e correnti restano quelli del gioco, e l'altezza dell'acqua la dà il
  livello. L'acqua si vede anche nell'editor, nella mappa e nella miniatura del livello.

### Scenografie e nemici ridisegnati

Un plugin può dare un altro aspetto alle scenografie e ai nemici del gioco. Il livello resta fatto di palme e di Moto
Bug: nel suo bioma si vedono come funghi e rospi, e chi lo apre senza il plugin vede quelli di serie.

```ts
scenery: {
  palm: 'mushroom', // basta il nome di un'immagine di `images`
  cactus: { image: 'reeds', frameTicks: 10, label: 'Canne' }, // più fotogrammi e il nome nell'editor
},
badniks: {
  motobug: { image: 'toad', label: 'Rospo' },
  crabmeat: { image: 'crab', aim: 'crab-aim', fire: 'crab-fire', shot: 'pea' },
},
```

- **`scenery`**: i tipi sono `palm`, `sunflower_ghz`, `purple_flower`, `waterfall`, `ruins_pillar`, `lavafall`,
  `foundry_stack`, `ice_crystal`, `pine_snow`, `jungle_fern`, `jungle_totem`, `cactus`, `obelisk`, `neon_sign`,
  `neon_lamp`, `fortress_pylon` e `fortress_antenna`. Il punto d'appoggio dell'immagine è dove la scenografia tocca terra.
  Per `waterfall` e `lavafall` l'immagine è il getto: centrato, ripetuto in verticale fino in fondo.
- Lo strumento «Decoro» dell'editor propone, fra i dieci decori delle Zone 4–8 (da `ice_crystal` in poi), quelli che il
  plugin ridisegna; se non ne ridisegna, quelli del `base`.
- **`badniks`**: `image` è il nemico che si muove, `aim` mentre prende la mira, `fire` mentre spara (senza, `image`),
  `shot` il suo colpo o le sfere di Sol. Le immagini guardano a sinistra e il gioco le gira; il punto d'appoggio è il
  centro del nemico. Movimento, colpi e contatto restano quelli del gioco, quindi conviene stare vicino alle sue misure:

  | Tipo | Misura di serie | Centro |
  | --- | --- | --- |
  | `motobug` | 40×29 | 14 px sopra il pavimento |
  | `crabmeat` (mira, spara) | 44×31 | 15 px sopra il pavimento |
  | `newtron` (mira, spara) | 39×39 | 19 px sopra il pavimento |
  | `buzzbomber` (mira, spara) | 46×25 | in volo |
  | `coconuts` (mira, spara) | 26×45 | sull'albero, 14 px sotto la testa |
  | `chopper`, `masher` | 30×32, 27×32 | saltano, e non si girano |
  | `sol` | 16×16, sfere a 26 px | in volo |

- Newtron resta mimetizzato come quello di serie. Il colpo di `buzzbomber` vale anche per i nemici dei plugin che
  sparano senza una `skin`; i colpi dei boss non cambiano.
- `frameTicks` è quanto resta un fotogramma (di serie 8, i colpi 4). Finché un'immagine non è arrivata si vede quella di
  serie: mai un nemico invisibile.
- Per un nemico col suo comportamento c'è `registerBadnikPlugin`; per una scenografia in più, non al posto di una del
  gioco, un gimmick che si disegna e non fa niente.

`registerMusicPlugin({ id, url, loopStart?, loopEnd? })` aggiunge una musica: si suona da capo, poi si ripete il
tratto da `loopStart` a `loopEnd` (in secondi; di serie tutto il file), così un'introduzione si sente una volta
sola. Con le scarpe veloci accelera come le musiche delle Zone. Le musiche di serie possono avere un'introduzione
allo stesso modo, in `MUSIC_LOOPS` ([web/src/game/audio.ts](../web/src/game/audio.ts)).

## Plugin di serie

I due esempi (Hopbot e Ventola), gli otto nemici di zona (uno per bioma) e i cinque gimmick di zona.
Il livello di prova «Officina dei plugin» (menu → SCEGLI LIVELLO → LIVELLI DI PROVA → OFFICINA DEI PLUGIN, o TEMPLATE nell'editor) mette in fila
gli otto nemici e i cinque gimmick di zona.

### Badnik

| `kind` | Nome | Bioma | Posizione | Raggio | Parametri: default (min–max, passo) |
| --- | --- | --- | --- | --- | --- |
| `hopbot` | Hopbot | — | terra | 12 | `hop` 48 (16–112, 8) · `patrol` 64 (0–192, 8) · `wait` 50 (20–140, 5) |
| `skimmer` | Gabbiadrone | emerald | aria | 10 | `patrol` 64 (0–192, 8) · `dive` 80 (32–160, 8) · `speed` 100 (50–200, 10) |
| `glyph-sentry` | Sentinella | ruins | terra | 11 | `range` 160 (64–256, 16) · `every` 110 (60–240, 10) · `mode` 0 (0–2, 1): 0 dritti, 1 ad arco, 2 misti |
| `slag-roller` | Rotolascorie | foundry | terra | 9 | `speed` 100 (50–200, 10) · `cycle` 240 (120–480, 20) · `patrol` 192 (48–640, 16) |
| `icicle-drop` | Stalattibot | ice | aria | 8 | `width` 96 (32–192, 16) · `regrow` 180 (0–600, 30; 0 = mai) · `shards` 1 (0–1) |
| `thread-spider` | Ragnobot | jungle | aria | 9 | `length` 96 (32–192, 8) · `speed` 100 (50–200, 10) · `pause` 40 (0–120, 10) |
| `dune-lurker` | Squalo dune | desert | terra | 12 | `sniff` 200 (64–320, 16) · `leap` 64 (32–112, 8) · `patrol` 160 (32–320, 16) |
| `strobe-drone` | Strobodrone | neon | aria | 10 | `patrol` 96 (0–192, 8) · `reload` 90 (45–180, 15) · `laser` 5 (3–8, 1) |
| `grav-mine` | Gravimina | fortress | aria | 11 | `accel` 100 (50–200, 10) · `leash` 128 (48–256, 16) · `cycle` 150 (90–300, 10) |

Stalattibot e Ragnobot si appendono a un soffitto solido o al fondo di un'isola attraversabile dal basso,
il più vicino dei due (`hangPointAbove` in zoneBadniks.ts). Il fondo di un'isola è quello disegnato, 27 px sotto la
cima della sua riga (`ISLAND_ART_DEPTH`), non quello della collisione (8 px): così il nemico non sembra infilato
nel blocco. Lo Stalattibot si aggancia solo se è subito sopra
(entro 16 px dal centro); altrimenti resta dove lo si mette. Il Ragnobot parte da dove lo si mette (almeno 10 px
sotto il punto d'aggancio), che è il punto più alto della sua discesa: il filo sale fino al soffitto o all'isola
entro 160 px, altrimenti è un moncone corto.

### Gimmick

| `kind` | Nome | Bioma | Posizione | Parametri: default (min–max, passo) |
| --- | --- | --- | --- | --- |
| `updraft_fan` | Ventola | — | terra | `height` 112 (48–256, 8) · `power` 35 (10–80, 5) |
| `steam-piston` | Pistone | foundry | terra | `rise` 96 (32–256, 8) · `speed` 100 (50–200, 10) · `wait` 60 (0–240, 10) |
| `vine-hammock` | Amaca | jungle | terra | `power` 100 (60–160, 10) · `levels` 3 (1–3, 1) · `width` 40 (32–64, 8) |
| `sand-skiff` | Zattera | desert | aria | `distance` 256 (64–960, 16) · `speed` 100 (50–200, 10) · `dir` 0 (0 destra, 1 sinistra) |
| `boost-hoop` | Anello bussola | neon | aria | `angle` 0 (0–315, 45) · `sweep` 0 (0–180, 45; 0 = fisso) · `speed` 10 (6–16, 1) · `size` 14 (10–24, 2) |
| `sea-kite` | Aquilone | emerald | terra | da `dx1`/`dy1` a `dx6`/`dy6` (−64–64 tile, passo 0,5; di serie 4/−4, 8/−2, 6/2) · `speed` 4 (4–8, 1) |
| `spring-8` | Molla 8 dir. | — | aria | `dir` 90 (0–315, 45) · `power` 10 (6–16, 1; da 13 rossa) |
| `path-platform` | Piattaforma percorso | — | aria | `dx1`/`dy1` 8/0, `dx2`/`dy2`, `dx3`/`dy3` 0 (−64–64 tile) · `speed` 1,5 (0,5–6, 0,5) · `loop` 0 (0–1) · `width` 3 (2–8 tile) · `channel` −1 (−1–255; −1 = sempre) |
| `path-tube` | Tubo | — | aria | da `dx1`/`dy1` a `dx5`/`dy5` (−64–64 tile) · `speed` 8 (4–16, 1) |
| `corkscrew` | Cavatappi | — | terra | `turns` 2 (1–4) · `span` 12 (8–16 tile) · `depth` 32 (16–56, 4) · `minSpeed` 5 (3–8, 0,5) |
| `switch` | Interruttore | — | terra | `channel` 1 (0–255) · `mode` 0 (0 resta acceso, 1 premuto, 2 alterna, 3 a tempo) · `seconds` 5 (1–30) |
| `door` | Porta | — | terra | `channel` 1 (0–255) · `height` 4 (2–12 tile) · `invert` 0 (0–1) · `speed` 2 (1–8) |
| `water-current` | Corrente | — | aria | `width` 8 (2–32 tile) · `height` 3 (1–32 tile) · `dir` 0 (0–270, 90) · `speed` 6 (2–12) |

Del Pistone sono solidi il piano in cima e, quando è alzato, lo stelo: di lato ci si ferma. Lo fa partire l'eroe, o
Tails guidato dal secondo giocatore; il Tails che segue da solo viene solo portato.

L'**Aquilone** tiene la maniglia 20 px sopra il punto d'appoggio, all'altezza delle mani. L'eroe che la tocca (e Tails
guidato dal secondo giocatore, se non porta l'eroe; il Tails che segue da solo no), di corsa o in salto, resta appeso 16 px sotto e segue la rotta (come il tubo, ogni tratto conta dal
punto prima e un tratto 0,0 la chiude). Con Salto si lascia in palla, con la velocità dell'aquilone e 6 px/f in più
verso l'alto; in fondo alla rotta lascia lui, alla velocità della rotta nella direzione dell'ultimo tratto, senza spinta in
su; se la rotta porterebbe il corpo nel terreno pieno, in un
muro o fuori dalla mappa lascia prima (controlla ogni 4 px). Poi torna al palo in 120 frame e solo lì si riprende. Chi
viene colpito o spostato dal gioco lo lascia; chi era portato da Tails lascia Tails.

Gli ultimi sette sono i **gimmick di serie** del motore ([web/src/game/stockGimmicks.ts](../web/src/game/stockGimmicks.ts)),
senza bioma, e usano la Plugin API estesa:

- **Molla** in 8 direzioni, solida (`solidBox`): spinge solo dalla faccia colorata (in diagonale da tutte e due),
  con la forza piena su ogni asse come le molle classiche; di lato blocca i comandi per 16 frame. Corpo e spirale
  hanno i colori delle molle del bioma, il cuscinetto è rosso o giallo come quello delle molle classiche.
- **Piattaforma** e **tubo** seguono un percorso di tratti in tile, ognuno contato dal punto prima (un tratto 0,0
  chiude il percorso). La piattaforma va avanti e indietro o in giro chiuso; con un canale si muove solo a canale
  acceso; alla rinascita torna all'inizio. Il tubo prende chi entra dalla bocca e lo porta in palla, anche dentro il
  terreno, con `objectControl` dell'eroe (niente fisica né comandi), poi lo lancia dall'uscita nella direzione
  dell'ultimo tratto; è disegnato davanti all'eroe (`layer: 'front'`). Chi entra lascia Tails, che non lo riprende
  finché è nel tubo; se il gioco lo sposta altrove (ritorno da uno Special Stage) il tubo lo lascia. Dentro il vetro
  nessuno si fa male (`shieldsHeld`): i colpi rimbalzano, i nemici sul percorso si abbattono, quelli corazzati restano.
- **Cavatappi**: doppia rotaia a spirale attorno a un asse orizzontale, alta l'altezza più 32 px, che in basso tocca
  il suolo (va messo il suolo alle due estremità). Chi corre almeno alla velocità minima la percorre con i piedi sulla
  rotaia, capovolto in cima a ogni giro (`player.rollAngle`), e ci resta a ogni velocità; chi è lento resta sul suolo
  sotto. Disegnata in due passi (`drawFront`): l'altra rotaia passa davanti all'eroe mentre sale.
- **Interruttore** e **porta** si parlano su un canale: modi «resta acceso», «acceso mentre premuto», «alterna» e
  «a tempo»; la porta è una scatola piena che si arrotola verso l'alto e non si richiude su chi ci sta sotto.
- **Corrente**: rettangolo che trascina chi ci entra (anche a terra) o, verso l'alto, lo solleva; strisce davanti
  all'eroe. Una corrente che spinge contro un muro ci tiene fermo l'eroe: lasciare sempre un'uscita.

## Esempio minimo

Un nemico che oscilla in aria a destra e a sinistra del punto in cui lo si mette, in un file nuovo
`web/src/game/pendolo.ts`:

```ts
import { registerBadnikPlugin } from './plugins';

export const registerPendolo = () => registerBadnikPlugin({
  kind: 'pendolo',
  label: 'Pendolo',
  hitboxRadius: 10,
  placement: 'air',
  description: 'Sfera che oscilla: passa quando è dall\'altra parte.',
  config: [{ key: 'swing', label: 'Ampiezza px', default: 48, min: 16, max: 128, step: 8 }],
  create: (x, y, config) => ({ x, y, vx: 0, vy: 0, alive: true, data: { cx: x, swing: Number(config?.swing ?? 48) } }),
  step: (inst, ctx) => {
    inst.x = (inst.data.cx as number) + Math.sin(ctx.tick / 40) * (inst.data.swing as number);
  },
  draw: (ctx, inst, sx, sy) => {
    ctx.fillStyle = '#201018';
    ctx.fillRect(sx - 8, sy - 8, 16, 16);
    ctx.fillStyle = '#e04848';
    ctx.fillRect(sx - 7, sy - 7, 14, 14);
    ctx.fillStyle = '#ffd0c8';
    ctx.fillRect(sx - 5, sy - 5, 4, 3);
  },
});
```

Un file che nessuno importa non parte mai: per attivarlo, importa `registerPendolo` in
[web/src/game/builtinPlugins.ts](../web/src/game/builtinPlugins.ts) e chiamalo dentro `registerBuiltinPlugins()`.
Da lì il Pendolo compare nella scheda NEMICI dell'editor.

Buone regole: `step` non usa il DOM né numeri casuali non ripetibili (usa `ctx.tick` o un seme in `data`),
così la partita resta uguale a ogni prova; `draw` disegna in pixel interi attorno a `(screenX, screenY)`;
un avviso al giocatore (lampo, tremito) arriva prima del pericolo.
