# Sonic 1 Classic Physics Specification (60 FPS / Mega Drive Standards)

Tutti i valori sono espressi in subpixel o pixel per frame (1 subpixel = 1/256 pixel = 0.00390625 px).
Qui riportati direttamente in pixel/frame a 60 Hz:

## Parametri di Movimento (Grounded)
- ACCELERATION (acc): 0.046875 px/frame^2
- DECELERATION (dec): 0.5 px/frame^2
- FRICTION (frc): 0.046875 px/frame^2
- TOP_SPEED (top): 6.0 px/frame (può essere superata con roll o pendenze)
- SLOPE_FACTOR (slp): 0.125 px/frame^2

## Parametri Aerei (Airborne)
- AIR_ACCEL: 0.09375 px/frame^2
- GRAVITY: 0.21875 px/frame^2
- JUMP_FORCE: 6.5 px/frame (verso l'alto: -6.5 px/frame)
- JUMP_RELEASE_CAP: -4.0 px/frame (se il tasto salto viene rilasciato in salita)

## Parametri di Rotolamento (Rolling)
- ROLL_DECEL: 0.125 px/frame^2
- ROLL_FRICTION: 0.0234375 px/frame^2
- ROLL_SLOPE_UP: 0.078125 px/frame^2
- ROLL_SLOPE_DOWN: 0.3125 px/frame^2
- MIN_ROLL_SPEED: 1.03125 px/frame

## Sensori e Bounding Box
- Player Size (Normal): Width = 18 px, Height = 38 px
- Player Size (Rolling): Width = 14 px, Height = 28 px
- Sensor Setup: 
  - Due sensori verticali distanziati di 18 px (Left Foot, Right Foot)
  - Distanza sensori dal centro: X = -9 px e X = +9 px
  - Due sensori orizzontali all'altezza della vita per i muri (Left, Right)
