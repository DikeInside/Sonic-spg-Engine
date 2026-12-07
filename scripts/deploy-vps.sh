#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Pulling latest main from GitHub..."
git pull --ff-only origin main

echo "==> Installing dependencies & running tests..."
cd "$ROOT_DIR/web"
npm ci
npm test

echo "==> Building production static bundle (web/dist)..."
npm run build

echo "==> Deploy build ready at: $ROOT_DIR/web/dist"
