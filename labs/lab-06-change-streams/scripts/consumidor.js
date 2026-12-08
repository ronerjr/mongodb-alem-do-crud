// Consome inserções de pedidos com change stream e guarda o token após cada evento.
// Variáveis: LIMITE (eventos antes de "cair", padrão 1000), TEMPO_S (padrão 60)
// Na segunda execução, retoma do último token salvo.
const LIMITE = parseInt(process.env.LIMITE || "1000", 10)
const TEMPO_S = parseInt(process.env.TEMPO_S || "60", 10)

const banco = db.getSiblingDB("aurora_lab06")
const checkpoint = banco.checkpoint
const processados = banco.processados

const salvo = checkpoint.findOne({ _id: "consumidor" })
const opcoes = { fullDocument: "updateLookup" }
if (salvo) {
  opcoes.resumeAfter = salvo.token
  print("retomando do token salvo")
} else {
  print("primeira execução: começando do momento atual")
}

const fluxo = banco.pedidos.watch([{ $match: { operationType: "insert" } }], opcoes)

let recebidos = 0
const fim = Date.now() + TEMPO_S * 1000
while (recebidos < LIMITE && Date.now() < fim) {
  const evento = fluxo.tryNext()
  if (!evento) { sleep(50); continue }
  // Idempotente: a mesma inserção, reprocessada, não duplica o resultado
  processados.updateOne({ _id: evento.documentKey._id }, { $set: { tenantId: evento.fullDocument.tenantId } }, { upsert: true })
  checkpoint.updateOne({ _id: "consumidor" }, { $set: { token: evento._id } }, { upsert: true })
  recebidos++
}

print(`consumidor: ${recebidos} eventos nesta execução, ${processados.countDocuments({})} pedidos processados no total`)
