// Lab 02 — Embed vs. reference: leitura, crescimento de array e limite de 16 MiB.
// Execução: labs/_infra/run.sh labs/lab-02-embed-vs-reference/scripts/medir.js

const banco = db.getSiblingDB("aurora_lab02")
banco.dropDatabase()

const PEDIDOS = 50000
const ITENS_POR_PEDIDO = 8

// Modelo A: itens embutidos no pedido
const embed = banco.pedidosEmbed
// Modelo B: itens em coleção própria, referenciando o pedido
const ref = banco.pedidosRef
const itensRef = banco.itensRef

const lotesEmbed = []
const lotesRef = []
const lotesItens = []
for (let i = 0; i < PEDIDOS; i++) {
  const itens = Array.from({ length: ITENS_POR_PEDIDO }, (_, j) => ({
    produtoId: `prod-${(i + j) % 500}`,
    nome: `Produto ${j}`,
    precoUnitario: NumberDecimal("79.90"),
    quantidade: 1 + (j % 3)
  }))
  lotesEmbed.push({ _id: i, tenantId: `loja-${i % 200}`, status: "pago", itens })
  lotesRef.push({ _id: i, tenantId: `loja-${i % 200}`, status: "pago" })
  itens.forEach(it => lotesItens.push({ ...it, pedidoId: i }))
}
embed.insertMany(lotesEmbed, { ordered: false })
ref.insertMany(lotesRef, { ordered: false })
itensRef.insertMany(lotesItens, { ordered: false })
itensRef.createIndex({ pedidoId: 1 })

// Tamanho BSON de um documento, via agregação ($bsonSize)
function tamanhoBson(colecao, filtro) {
  return colecao.aggregate([{ $match: filtro }, { $limit: 1 }, { $project: { t: { $bsonSize: "$$ROOT" } } }]).next().t
}

function medirMs(rotulo, fn, repeticoes = 300) {
  const inicio = Date.now()
  for (let i = 0; i < repeticoes; i++) fn(i)
  const total = Date.now() - inicio
  print(`${rotulo}: ${(total / repeticoes).toFixed(3)} ms por leitura`)
}

print("\n=== 1. Ler um pedido com seus itens ===")
medirMs("Embed (1 consulta)", i => embed.findOne({ _id: (i * 7) % PEDIDOS }))
medirMs("Reference (2 consultas)", i => {
  const id = (i * 7) % PEDIDOS
  ref.findOne({ _id: id })
  itensRef.find({ pedidoId: id }).toArray()
})

print("\n=== 2. Array sem limite: histórico crescendo ===")
const pedidoCrescente = 999999
embed.insertOne({ _id: pedidoCrescente, tenantId: "loja-x", status: "pago", historico: [] })
for (let n = 1; n <= 5000; n += 1000) {
  const eventos = Array.from({ length: 1000 }, (_, k) => ({ status: "evento", em: new Date(), seq: n + k }))
  embed.updateOne({ _id: pedidoCrescente }, { $push: { historico: { $each: eventos } } })
  const tam = tamanhoBson(embed, { _id: pedidoCrescente })
  print(`eventos: ${n + 999} | tamanho do documento: ${tam} bytes`)
}

// Mesmo volume na modelagem por referência: documentos pequenos e inserções constantes
const eventos = banco.eventosPedido
eventos.createIndex({ pedidoId: 1, em: 1 })
eventos.insertMany(Array.from({ length: 5000 }, (_, k) => ({ pedidoId: pedidoCrescente, status: "evento", em: new Date(), seq: k })))
print(`referência: ${eventos.countDocuments({ pedidoId: pedidoCrescente })} eventos, cada um com ~${tamanhoBson(eventos, {})} bytes`)

print("\n=== 3. Limite de 16 MiB por documento ===")
try {
  const grande = "x".repeat(17 * 1024 * 1024)
  embed.insertOne({ _id: "gigante", payload: grande })
  print("inseriu (inesperado)")
} catch (erro) {
  // O driver rejeita o documento antes de enviar, pelo mesmo limite de 16 MiB do servidor.
  print(`erro esperado (${erro.name}): ${erro.message.slice(0, 100)}`)
}
