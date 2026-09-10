#include "audio_manager.h"

#ifdef HEADLESS_TEST

// Headless / CI mock implementation (no-ops, no Raylib / raudio dependencies)
void audio_manager_init(void) {}
void audio_manager_close(void) {}
void audio_manager_play_sfx(SfxType sfx) { (void)sfx; }
void audio_manager_play_spindash_rev(float charge) { (void)charge; }
void audio_manager_play_music(BgmType bgm) { (void)bgm; }
void audio_manager_update(void) {}

#else

#include <stdio.h>
#include "raylib.h"

static Sound s_sounds[SFX_COUNT];
static Music s_musics[BGM_COUNT];
static BgmType s_current_bgm = BGM_NONE;
static bool s_audio_ready = false;

void audio_manager_init(void) {
    InitAudioDevice();
    if (!IsAudioDeviceReady()) {
        printf("[AUDIO] Warning: Audio device could not be initialized.\n");
        s_audio_ready = false;
        return;
    }

    s_audio_ready = true;

    // Load SFX
    s_sounds[SFX_JUMP]             = LoadSound("assets/sfx/jump.wav");
    s_sounds[SFX_RING]             = LoadSound("assets/sfx/ring.wav");
    s_sounds[SFX_SPINDASH_REV]     = LoadSound("assets/sfx/spindash_rev.wav");
    s_sounds[SFX_SPINDASH_RELEASE] = LoadSound("assets/sfx/spindash_release.wav");
    s_sounds[SFX_EXPLOSION]        = LoadSound("assets/sfx/explosion.wav");
    s_sounds[SFX_HURT]             = LoadSound("assets/sfx/hurt.wav");
    s_sounds[SFX_BUMPER]           = LoadSound("assets/sfx/bumper.wav");

    // Load BGM Streams
    s_musics[BGM_TITLE] = LoadMusicStream("assets/music/title_theme.ogg");
    s_musics[BGM_STAGE] = LoadMusicStream("assets/music/stage_theme.ogg");

    s_musics[BGM_TITLE].looping = true;
    s_musics[BGM_STAGE].looping = true;

    s_current_bgm = BGM_NONE;

    printf("[AUDIO] Audio manager initialized successfully (raudio).\n");
}

void audio_manager_close(void) {
    if (!s_audio_ready) return;

    // Stop current music
    if (s_current_bgm > BGM_NONE && s_current_bgm < BGM_COUNT) {
        if (IsMusicReady(s_musics[s_current_bgm])) {
            StopMusicStream(s_musics[s_current_bgm]);
        }
    }

    // Unload Music Streams
    for (int i = 1; i < BGM_COUNT; i++) {
        if (IsMusicReady(s_musics[i])) {
            UnloadMusicStream(s_musics[i]);
        }
    }

    // Unload SFX
    for (int i = 0; i < SFX_COUNT; i++) {
        if (IsSoundReady(s_sounds[i])) {
            UnloadSound(s_sounds[i]);
        }
    }

    CloseAudioDevice();
    s_audio_ready = false;
    printf("[AUDIO] Audio manager shut down.\n");
}

void audio_manager_play_sfx(SfxType sfx) {
    if (!s_audio_ready) return;
    if (sfx >= 0 && sfx < SFX_COUNT) {
        if (IsSoundReady(s_sounds[sfx])) {
            SetSoundPitch(s_sounds[sfx], 1.0f);
            PlaySound(s_sounds[sfx]);
        }
    }
}

void audio_manager_play_spindash_rev(float charge) {
    if (!s_audio_ready) return;
    if (IsSoundReady(s_sounds[SFX_SPINDASH_REV])) {
        float pitch = 1.0f + (charge / 12.0f) * 0.8f;
        SetSoundPitch(s_sounds[SFX_SPINDASH_REV], pitch);
        PlaySound(s_sounds[SFX_SPINDASH_REV]);
    }
}

void audio_manager_play_music(BgmType bgm) {
    if (!s_audio_ready) return;
    if (bgm == s_current_bgm) return;

    // Stop existing track
    if (s_current_bgm > BGM_NONE && s_current_bgm < BGM_COUNT) {
        if (IsMusicReady(s_musics[s_current_bgm])) {
            StopMusicStream(s_musics[s_current_bgm]);
        }
    }

    s_current_bgm = bgm;

    // Start requested track
    if (s_current_bgm > BGM_NONE && s_current_bgm < BGM_COUNT) {
        if (IsMusicReady(s_musics[s_current_bgm])) {
            s_musics[s_current_bgm].looping = true;
            PlayMusicStream(s_musics[s_current_bgm]);
        }
    }
}

void audio_manager_update(void) {
    if (!s_audio_ready) return;
    if (s_current_bgm > BGM_NONE && s_current_bgm < BGM_COUNT) {
        if (IsMusicReady(s_musics[s_current_bgm])) {
            UpdateMusicStream(s_musics[s_current_bgm]);
        }
    }
}

#endif // HEADLESS_TEST
