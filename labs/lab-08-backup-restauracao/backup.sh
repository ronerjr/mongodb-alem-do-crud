#!/usr/bin/env bash
# Backup e restauração com as ferramentas oficiais, rodando dentro da imagem do MongoDB.
# Uso: labs/lab-08-backup-restauracao/backup.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
RUN="${HERE}/../_infra/run.sh"
IMAGE="${MONGO_IMAGE:-mongo:9.0.8}"
URI="mongodb://mongo1:27017,mongo2:27017,mongo3:27017/?replicaSet=rs0"
OUT="${HERE}/out"
mkdir -p "${OUT}"

echo "--- 1. dados de origem"
"${RUN}" "${HERE}/scripts/seed.js"

echo "--- 2. dump consistente com oplog, comprimido (--oplog exige replica set, sem --db)"
time docker run --rm --network aurora-labs --user "$(id -u):$(id -g)" \
  -v "${OUT}:/backup" "${IMAGE}" \
  mongodump --uri "${URI}" --oplog --gzip --archive=/backup/dump.gz
ls -lh "${OUT}/dump.gz"

echo "--- 3. simulação de restauração (--dryRun, sem importar)"
docker run --rm --network aurora-labs --user "$(id -u):$(id -g)" \
  -v "${OUT}:/backup" "${IMAGE}" \
  mongorestore --uri "${URI}" --gzip --archive=/backup/dump.gz \
  --nsInclude 'aurora_lab08.*' --nsFrom 'aurora_lab08.*' --nsTo 'aurora_restore.*' --dryRun --verbose 2>&1 | tail -3

echo "--- 4. restauração real para aurora_restore (ambiente de teste)"
# Remove só o destino da restauração; a origem precisa existir para a conferência.
"${RUN}" "${HERE}/scripts/limpar-restauracao.js"
time docker run --rm --network aurora-labs --user "$(id -u):$(id -g)" \
  -v "${OUT}:/backup" "${IMAGE}" \
  mongorestore --uri "${URI}" --gzip --archive=/backup/dump.gz \
  --nsInclude 'aurora_lab08.*' --nsFrom 'aurora_lab08.*' --nsTo 'aurora_restore.*' 2>&1 | tail -3

echo "--- 5. conferência"
"${RUN}" "${HERE}/scripts/conferir.js"
