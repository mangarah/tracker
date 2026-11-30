#!/usr/bin/env bash
# Jalankan di VPS: bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
docker compose up -d
