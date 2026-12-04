#ifndef PHYSICS_CONSTANTS_H
#define PHYSICS_CONSTANTS_H

// Sonic 1 Classic Physics Specifications (60 FPS / Mega Drive Standards)
// All values are in pixels/frame or pixels/frame^2 at 60 Hz.

// Ground movement parameters
#define ACC                 0.046875f   // Acceleration (0x000C in 8.8 fixed-point)
#define DEC                 0.5f        // Deceleration / active braking (0x0080)
#define FRC                 0.046875f   // Natural friction (0x000C)
#define TOP_SPEED           6.0f        // Default top running speed (0x0600)
#define SLOPE_FACTOR        0.125f      // Slope acceleration/deceleration (0x0020)

// Airborne movement parameters
#define AIR_ACCEL           0.09375f    // Air acceleration (0x0018 = 2 * ACC)
#define GRAVITY             0.21875f    // Gravity downward pull (0x0038)
#define JUMP_FORCE          (-6.5f)     // Jump impulse upwards (-0x0680)
#define JUMP_RELEASE_CAP    (-4.0f)     // Capped upward speed if jump released (-0x0400)
#define MAX_FALL_SPEED      16.0f       // Terminal vertical velocity (0x1000)

// Rolling parameters
#define ROLL_DECEL          0.125f      // Active braking while rolling (0x0020)
#define ROLL_FRICTION       0.0234375f  // Friction while rolling (0x0006)
#define ROLL_SLOPE_UP       0.078125f   // Uphill slope factor while rolling (0x0014)
#define ROLL_SLOPE_DOWN     0.3125f     // Downhill slope factor while rolling (0x0050)
#define MIN_ROLL_SPEED      1.03125f    // Minimum speed to maintain roll (0x0108)

// Spin Dash parameters (Sonic 2 Spec)
#define SPINDASH_INITIAL_CHARGE 2.0f
#define SPINDASH_CHARGE_STEP    2.0f
#define SPINDASH_MAX_CHARGE     12.0f

// Loop stickiness threshold (from loop_layout.md)
#define LOOP_DETACH_SPEED   2.5f        // Minimum tangential speed to stick to loop/ceilings

// Player Hitbox & Sensors (from physics_spec.md)
#define PLAYER_WIDTH             18.0f
#define PLAYER_HEIGHT            38.0f
#define PLAYER_HALF_WIDTH        9.0f
#define PLAYER_HALF_HEIGHT       19.0f

#define PLAYER_ROLL_WIDTH        14.0f
#define PLAYER_ROLL_HEIGHT       28.0f
#define PLAYER_ROLL_HALF_WIDTH   7.0f
#define PLAYER_ROLL_HALF_HEIGHT  14.0f

// Sensor offsets relative to center
#define SENSOR_LEFT_X           (-9.0f)
#define SENSOR_RIGHT_X           9.0f
#define SENSOR_DISTANCE          18.0f
#define SENSOR_WALL_OFFSET_X     10.0f

// Sonic Mania Drop Dash & Industrial Light Gimmick constants
#define DROPDASH_CHARGE_FRAMES   20
#define DROPDASH_SPEED           8.0f
#define UV_BOOST_SPEED           13.5f
#define LEDGE_DETACH_DROP        24.0f

#endif // PHYSICS_CONSTANTS_H
