CC ?= gcc
CFLAGS = -Wall -Wextra -std=c99 -O2 -I./src
RAYLIB_INC = -I./vendor/raylib/include
RAYLIB_LIB = ./vendor/raylib/lib/libraylib.a -lm -lpthread -ldl -lrt -lX11

BIN_DIR = bin
SRC_COMMON = src/sonic_math.c src/player.c src/terrain.c src/audio_manager.c src/enemies.c src/objects.c src/score_system.c src/level.c src/lab_gimmicks.c

all: $(BIN_DIR)/sonic_game $(BIN_DIR)/test_physics

$(BIN_DIR):
	mkdir -p $(BIN_DIR)

# Headless physics tests runner (No GUI / No window required)
$(BIN_DIR)/test_physics: tests/test_physics.c $(SRC_COMMON) | $(BIN_DIR)
	$(CC) $(CFLAGS) -DHEADLESS_TEST $^ -lm -o $@

# Interactive Raylib 60 FPS prototype
$(BIN_DIR)/sonic_game: src/main.c src/animation.c src/biomes.c src/vfx.c $(SRC_COMMON) | $(BIN_DIR)
	$(CC) $(CFLAGS) $(RAYLIB_INC) $^ $(RAYLIB_LIB) -o $@

test: $(BIN_DIR)/test_physics
	./$(BIN_DIR)/test_physics

run: $(BIN_DIR)/sonic_game
	./$(BIN_DIR)/sonic_game

clean:
	rm -rf $(BIN_DIR)

.PHONY: all test run clean
