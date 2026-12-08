#!/usr/bin/env bash
# Roda N workers em paralelo para cada modo e mostra o valor final.
# Uso: labs/lab-05-concorrencia/rodar.sh [modo] [workers] [N]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
RUN="${HERE}/../_infra/run.sh"
MODO="${1:-lost}"
WORKERS="${2:-4}"
N="${3:-500}"

"${RUN}" "${HERE}/scripts/reset.js" >/dev/null

for w in $(seq 1 "${WORKERS}"); do
  MODO="${MODO}" N="${N}" "${RUN}" "${HERE}/scripts/concorrencia.js" &
done
wait

echo "esperado: $((WORKERS * N))"
"${RUN}" "${HERE}/scripts/verificar.js"
