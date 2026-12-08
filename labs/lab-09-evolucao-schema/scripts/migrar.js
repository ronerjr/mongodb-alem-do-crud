// Lab 09 — expandir e contrair: campo preco (número) passa a precoDecimal (Decimal128), sem parar a leitura.
// FASE: seed | migrar | verificar   (padrão: seed)
const FASE = process.env.FASE || "seed"
const LOTE = parseInt(process.env.LOTE || "2000", 10)
const colecao = db.getSiblingDB("aurora_lab09").produtos

// Leitura que aceita os dois formatos durante a transição
function lerPreco(doc) {
  if (doc.precoDecimal !== undefined) return doc.precoDecimal.toString()
  return `${doc.preco.toFixed(2)} (formato antigo)`
}

if (FASE === "seed") {
  colecao.drop()
  const docs = Array.from({ length: 20000 }, (_, i) => ({ _id: i, nome: `produto ${i}`, preco: Math.round(i * 1.37 * 100) / 100 }))
  colecao.insertMany(docs)
  colecao.createIndex({ precoDecimal: 1 }, { sparse: true, name: "precoDecimal_1" })
  print(`seed: ${colecao.countDocuments({})} produtos no formato antigo`)
  print(`leitura agora: ${lerPreco(colecao.findOne({ _id: 5 }))}`)
}

if (FASE === "migrar") {
  let total = 0
  let lotes = 0
  while (true) {
    // Filtro que só pega o que falta: a migração é retomável
    const pendentes = colecao.find({ precoDecimal: { $exists: false } }, { preco: 1 }).limit(LOTE).toArray()
    if (pendentes.length === 0) break
    colecao.bulkWrite(pendentes.map(d => ({
      updateOne: {
        filter: { _id: d._id, precoDecimal: { $exists: false } },
        update: { $set: { precoDecimal: NumberDecimal(d.preco.toFixed(2)) } }
      }
    })), { ordered: false })
    total += pendentes.length
    lotes++
    sleep(50)
  }
  print(`migrar: ${total} documentos em ${lotes} lotes`)
  print(`leitura agora: ${lerPreco(colecao.findOne({ _id: 5 }))}`)
}

if (FASE === "verificar") {
  const total = colecao.countDocuments({})
  const migrados = colecao.countDocuments({ precoDecimal: { $exists: true } })
  print(`total ${total} | migrados ${migrados} | ${total === migrados ? "COMPLETO" : "FALTAM " + (total - migrados)}`)
  // Só remova o campo antigo depois que esta verificação passar, em um deploy separado
  print("fase contrair (opcional): colecao.updateMany({}, {$unset: {preco: 1}}) — rode só após o deploy que lê apenas precoDecimal")
}
