// Incrementa o contador N vezes, usando o modo informado em MODO.
// MODO=lost     leitura, cálculo na aplicação e escrita sem condição (perde atualizações)
// MODO=inc      operador $inc (atômico no documento)
// MODO=versao   leitura + escrita condicionada à versão, com nova tentativa em conflito
// MODO=tx       transação com withTransaction (com nova tentativa do driver em conflito)
// Variáveis: MODO (padrão lost), N (padrão 500)
const modo = process.env.MODO || "lost"
const N = parseInt(process.env.N || "500", 10)
const colecao = db.getSiblingDB("aurora_lab05").estoque

let conflitos = 0
const inicio = Date.now()

for (let i = 0; i < N; i++) {
  if (modo === "lost") {
    const doc = colecao.findOne({ _id: "sku-1" })
    colecao.updateOne({ _id: "sku-1" }, { $set: { quantidade: doc.quantidade + 1 } })
  } else if (modo === "inc") {
    colecao.updateOne({ _id: "sku-1" }, { $inc: { quantidade: 1 } })
  } else if (modo === "versao") {
    let feito = false
    while (!feito) {
      const doc = colecao.findOne({ _id: "sku-1" })
      const r = colecao.updateOne(
        { _id: "sku-1", versao: doc.versao },
        { $set: { quantidade: doc.quantidade + 1 }, $inc: { versao: 1 } }
      )
      if (r.modifiedCount === 1) feito = true
      else conflitos++
    }
  } else if (modo === "tx") {
    const sessao = db.getMongo().startSession()
    sessao.withTransaction(() => {
      const c = sessao.getDatabase("aurora_lab05").estoque
      const doc = c.findOne({ _id: "sku-1" })
      c.updateOne({ _id: "sku-1" }, { $set: { quantidade: doc.quantidade + 1 } })
    })
    sessao.endSession()
  } else {
    throw new Error(`MODO desconhecido: ${modo}`)
  }
}

print(`modo=${modo} N=${N} tempo=${Date.now() - inicio} ms conflitos_de_versao=${conflitos}`)
