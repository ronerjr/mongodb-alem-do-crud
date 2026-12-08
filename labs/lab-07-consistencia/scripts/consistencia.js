// Lab 07 — writeConcern, readConcern e troca de primário.
// Execução: labs/_infra/run.sh labs/lab-07-consistencia/scripts/consistencia.js

const banco = db.getSiblingDB("aurora_lab07")
banco.dados.drop()
const dados = banco.dados

print("\n=== 1. Custo de latência: w:1 versus w:majority ===")
function inserir(writeConcern, n) {
  const inicio = Date.now()
  for (let i = 0; i < n; i++) {
    dados.insertOne({ rodada: writeConcern, i, em: new Date() }, { writeConcern })
  }
  return Date.now() - inicio
}
const tW1 = inserir({ w: 1 }, 300)
const tMaj = inserir({ w: "majority" }, 300)
print(`w:1         -> ${(tW1 / 300).toFixed(2)} ms por escrita`)
print(`w:majority  -> ${(tMaj / 300).toFixed(2)} ms por escrita`)

print("\n=== 2. Leitura em secundário logo após a escrita ===")
function lerSecundarioAposEscrita(writeConcern, readConcern, n) {
  let vazios = 0
  for (let i = 0; i < n; i++) {
    const id = `marca-${writeConcern.w}-${readConcern}-${i}`
    dados.insertOne({ _id: id }, { writeConcern })
    const achou = dados.find({ _id: id })
      .readPref("secondary")
      .readConcern(readConcern)
      .toArray()
    if (achou.length === 0) vazios++
  }
  return vazios
}
print(`escrita w:1, leitura secundária, readConcern local: ${lerSecundarioAposEscrita({ w: 1 }, "local", 200)} de 200 não encontrados`)
print(`escrita w:majority, leitura secundária, readConcern majority: ${lerSecundarioAposEscrita({ w: "majority" }, "majority", 200)} de 200 não encontrados`)

print("\n=== 3. Troca de primário durante escritas ===")
const primarioAntes = db.hello().primary
print(`primário antes: ${primarioAntes}`)
const inicio = Date.now()
// Pede ao primário atual que renuncie por 10 segundos
db.adminCommand({ replSetStepDown: 10, force: true })
let primeiraOk = null
for (let i = 0; i < 60; i++) {
  try {
    dados.insertOne({ _id: `pos-troca-${i}` }, { writeConcern: { w: "majority" } })
    primeiraOk = Date.now() - inicio
    break
  } catch (erro) {
    sleep(500)
  }
}
const primarioDepois = db.hello().primary
print(`primário depois: ${primarioDepois}`)
print(`primeira escrita bem-sucedida após ${primeiraOk === null ? "?" : primeiraOk} ms da renúncia`)
print("Com retryWrites ativo (padrão), o driver repete escritas transitórias; o intervalo acima inclui essas tentativas.")
