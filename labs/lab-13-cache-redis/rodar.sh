#!/usr/bin/env bash
# Roda o benchmark do laboratório 13 num container Node.js na rede aurora-labs.
# Pré-requisitos: cluster de laboratórios no ar (labs/_infra) e Redis (docker compose up -d).
set -euo pipefail
cd "$(dirname "$0")"
docker compose up -d >/dev/null
docker run --rm --network aurora-labs -e N -e CONCORRENCIA -e LEITURAS \
  -v "$(pwd)/scripts:/app:ro" -w /app node:22-alpine \
  sh -c "mkdir -p /tmp/deps && cd /tmp/deps && npm install --silent redis@4 mongodb@6 && NODE_PATH=/tmp/deps/node_modules node /app/bench.js"
