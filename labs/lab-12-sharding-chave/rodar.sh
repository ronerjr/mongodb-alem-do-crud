#!/usr/bin/env bash
# Executa um script mongosh no mongos do cluster sharded do laboratório 12.
# Uso: MODO=composta ./rodar.sh scripts/distribuicao.js
set -euo pipefail
cd "$(dirname "$0")"
SCRIPT="$1"
docker run --rm --network aurora-sharding --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e MODO -e N -e LOTE \
  -v "$(pwd)/scripts:/scripts:ro" mongo:9.0.8 \
  mongosh "mongodb://mongos:27017" --quiet "/scripts/$(basename "$SCRIPT")"
