// Mostra o valor final do contador, para comparar com o esperado (workers × N).
const doc = db.getSiblingDB("aurora_lab05").estoque.findOne({ _id: "sku-1" })
print(`valor final: ${doc.quantidade} (versão ${doc.versao ?? "n/a"})`)
