// Dados para o backup: 50 mil pedidos e um índice.
const banco = db.getSiblingDB("aurora_lab08")
banco.pedidos.drop()
const lote = []
for (let i = 0; i < 50000; i++) {
  lote.push({ tenantId: `loja-${i % 100}`, status: i % 3 ? "pago" : "enviado", total: NumberDecimal("10.00"), criadoEm: new Date() })
  if (lote.length === 5000) { banco.pedidos.insertMany(lote); lote.length = 0 }
}
banco.pedidos.createIndex({ tenantId: 1, status: 1, criadoEm: -1 }, { name: "tenant_status_criado" })
print(`pedidos: ${banco.pedidos.countDocuments({})} | índices: ${banco.pedidos.getIndexes().length}`)
