#!/usr/bin/env bash
# Consumidor começa antes do produtor. Na primeira execução, ele cai após 120 eventos.
# A segunda execução retoma do último token salvo e processa o restante.
# Uso: labs/lab-06-change-streams/rodar.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
RUN="${HERE}/../_infra/run.sh"

"${RUN}" "${HERE}/scripts/reset.js"

echo "--- execução 1: consumidor sobe primeiro e cai após 120 eventos"
LIMITE=120 TEMPO_S=90 "${RUN}" "${HERE}/scripts/consumidor.js" &
CONSUMIDOR1=$!
sleep 4

echo "--- produtor insere 300 pedidos"
N=300 "${RUN}" "${HERE}/scripts/produtor.js"
wait "${CONSUMIDOR1}"

echo "--- execução 2: retoma do token salvo e processa o restante"
LIMITE=180 TEMPO_S=90 "${RUN}" "${HERE}/scripts/consumidor.js"

echo "--- conferência"
"${RUN}" "${HERE}/scripts/contar.js"
