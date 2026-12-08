#!/usr/bin/env bash
# Executa um script mongosh contra o replica set dos laboratórios.
# Uso: labs/_infra/run.sh <caminho/do/script.js>
# Variáveis opcionais: MONGO_URI (padrão: replica set rs0) e MONGO_IMAGE (padrão: mongo:9.0.8).
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "uso: $0 <script.js>" >&2
  exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "$1")" && pwd)"
SCRIPT_NAME="$(basename "$1")"
IMAGE="${MONGO_IMAGE:-mongo:9.0.8}"
URI="${MONGO_URI:-mongodb://mongo1:27017,mongo2:27017,mongo3:27017/?replicaSet=rs0}"

if ! docker network inspect aurora-labs >/dev/null 2>&1; then
  echo "A rede aurora-labs não existe. Suba o cluster com:" >&2
  echo "  docker compose -f labs/_infra/docker-compose.yml up -d" >&2
  exit 1
fi

docker run --rm --network aurora-labs \
  --user "$(id -u):$(id -g)" -e HOME=/tmp -e MODO -e N -e RODADA -e SEED -e LIMITE -e TEMPO_S -e FASE -e LOTE -e N_BANCOS \
  -v "${SCRIPT_DIR}:/scripts:ro" \
  "${IMAGE}" \
  mongosh "${URI}" --quiet "/scripts/${SCRIPT_NAME}"
