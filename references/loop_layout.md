# Gauntlet Loop Geometry & Layer Switching Spec

## Dimensioni del Loop
- Diametro standard: 128x128 pixel (o 256x256 pixel a risoluzione raddoppiata).
- Geometria: Angolo di superficie continuo da 0° a 360° (0 = piano, 90 = muro verticale dx, 180 = soffitto, 270 = muro verticale sx).

## Logica di Aderenza (Ground Stickiness)
- Se il personaggio è a terra e la velocità tangenziale |ground_speed| >= 2.5 px/frame:
  - Il personaggio RIMANE incollato alla superficie orientandosi secondo la normale dell'angolo del terreno.
- Se |ground_speed| < 2.5 px/frame e l'angolo è compreso tra 45° e 315° (salita ripida o soffitto):
  - Il personaggio SI STACCA immediatamente (grounded = false).
  - La velocità tangenziale si scompone in velocità X e Y cartesiana.
  - Subentra la gravità standard (+0.21875 verso il basso).

## Switch dei Layer (Bitmask)
- Layer 0: Percorso esterno / Pavimento / Tunnel inferiore.
- Layer 1: Superficie superiore / Sovrappasso del loop.
- Trigger A (Salita a circa 45°):
  - Se attraversato con velocità > 0 (verso l'interno): imposta Player Collision Layer su Layer 1.
  - Se attraversato all'indietro (velocità < 0): imposta Layer su Layer 0.
- Trigger B (Discesa a circa 315° o piano d'uscita):
  - Se attraversato uscendo: imposta Player Collision Layer su Layer 0.
  - Se attraversato entrando in retromarcia: imposta Layer su Layer 1.