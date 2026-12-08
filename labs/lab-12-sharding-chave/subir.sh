#!/usr/bin/env bash
# Sobe o cluster sharded do laboratório 12, inicia os replica sets e registra os shards no mongos.
set -euo pipefail
cd "$(dirname "$0")"
IMAGE="${MONGO_IMAGE:-mongo:9.0.8}"

# Espera um componente responder. O mongos só responde depois que o config server estiver pronto.
esperar() {
  for _ in $(seq 1 90); do
    if docker run --rm --network aurora-sharding "$IMAGE" mongosh "mongodb://$1:27017/?directConnection=true" \
        --quiet --eval 'db.runCommand({ ping: 1 }).ok' >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "tempo esgotado esperando $1" >&2
  return 1
}

run() {
  docker run --rm --network aurora-sharding -e HOME=/tmp --user "$(id -u):$(id -g)" \
    -v "$(pwd)/scripts:/scripts:ro" "$IMAGE" mongosh "$1" --quiet "/scripts/$2"
}

docker compose up -d
esperar cfg
esperar sh1
esperar sh2
run "mongodb://cfg:27017/?directConnection=true" init-cfg.js
run "mongodb://sh1:27017/?directConnection=true" init-sh1.js
run "mongodb://sh2:27017/?directConnection=true" init-sh2.js
esperar mongos
run "mongodb://mongos:27017" registrar-shards.js
