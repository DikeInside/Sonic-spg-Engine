#ifndef SONIC_MATH_H
#define SONIC_MATH_H

#include <stdbool.h>

#define PI_F 3.14159265358979323846f
#define DEG2RAD_F (PI_F / 180.0f)
#define RAD2DEG_F (180.0f / PI_F)

// Angular conversions
float deg_to_rad(float deg);
float rad_to_deg(float rad);
float normalize_angle_360(float deg);

// Trigonometry in degrees
float sonic_sin(float deg);
float sonic_cos(float deg);

// Math helpers
float clampf(float val, float min_val, float max_val);
float signf_val(float val);
float absf_val(float val);
bool float_approx_equal(float a, float b, float epsilon);

#endif // SONIC_MATH_H
