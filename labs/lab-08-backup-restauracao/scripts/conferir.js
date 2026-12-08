// Compara contagem e índices da restauração com a origem.
const origem = db.getSiblingDB("aurora_lab08").pedidos
const destino = db.getSiblingDB("aurora_restore").pedidos
print(`origem: ${origem.countDocuments({})} pedidos, ${origem.getIndexes().length} índices`)
print(`restaurado: ${destino.countDocuments({})} pedidos, ${destino.getIndexes().length} índices`)
print(destino.countDocuments({}) === origem.countDocuments({}) ? "CONFERE" : "DIVERGE")
