#include "sonic_math.h"
#include <math.h>

float deg_to_rad(float deg) {
    return deg * DEG2RAD_F;
}

float rad_to_deg(float rad) {
    return rad * RAD2DEG_F;
}

float normalize_angle_360(float deg) {
    deg = fmodf(deg, 360.0f);
    if (deg < 0.0f) {
        deg += 360.0f;
    }
    return deg;
}

float sonic_sin(float deg) {
    float norm = normalize_angle_360(deg);
    if (norm == 0.0f || norm == 180.0f) return 0.0f;
    if (norm == 90.0f) return 1.0f;
    if (norm == 270.0f) return -1.0f;
    return sinf(deg_to_rad(norm));
}

float sonic_cos(float deg) {
    float norm = normalize_angle_360(deg);
    if (norm == 90.0f || norm == 270.0f) return 0.0f;
    if (norm == 0.0f) return 1.0f;
    if (norm == 180.0f) return -1.0f;
    return cosf(deg_to_rad(norm));
}

float clampf(float val, float min_val, float max_val) {
    if (val < min_val) return min_val;
    if (val > max_val) return max_val;
    return val;
}

float signf_val(float val) {
    if (val > 0.0f) return 1.0f;
    if (val < 0.0f) return -1.0f;
    return 0.0f;
}

float absf_val(float val) {
    return fabsf(val);
}

bool float_approx_equal(float a, float b, float epsilon) {
    return fabsf(a - b) <= epsilon;
}
