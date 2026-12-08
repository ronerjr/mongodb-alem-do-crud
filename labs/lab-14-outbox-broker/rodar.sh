#!/usr/bin/env bash
# Roda as fases do lab-14 num container Node.js na rede aurora-labs.
# Pré-requisitos: cluster de laboratórios no ar (labs/_infra) e RabbitMQ (docker compose up -d).
set -euo pipefail
cd "$(dirname "$0")"
docker compose up -d >/dev/null
fase() {
  docker run --rm --network aurora-labs -e FASE="$1" -e N -e CRASH_CONSUMO -e CRASH_PUBLICA \
    -v "$(pwd)/scripts:/app:ro" -w /app node:22-alpine \
    sh -c "mkdir -p /tmp/deps && cd /tmp/deps && npm install --silent mongodb@6 amqplib@0.10 && NODE_PATH=/tmp/deps/node_modules node /app/outbox-broker.js"
}
fase criar
CRASH_PUBLICA=23 fase publicar     # primeira passagem: alguns eventos ficam sem marca após o envio (queda simulada)
CRASH_PUBLICA=0 fase publicar    # segunda passagem: reenvia os que não foram marcados, sem nova queda
CRASH_CONSUMO=100 fase consumir  # consumidor cai depois de processar, antes de confirmar (ack)
CRASH_CONSUMO=0 fase consumir    # novo consumidor recebe as entregas não confirmadas
fase conferir
