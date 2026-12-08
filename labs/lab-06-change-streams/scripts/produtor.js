// Insere pedidos devagar, para o consumidor ter tempo de processar.
// Variáveis: N (padrão 300)
const N = parseInt(process.env.N || "300", 10)
const colecao = db.getSiblingDB("aurora_lab06").pedidos
for (let i = 0; i < N; i++) {
  colecao.insertOne({ _id: `pedido-${i}`, tenantId: `loja-${i % 20}`, total: NumberDecimal("10.00"), criadoEm: new Date() })
  sleep(20)
}
print(`produtor: ${N} pedidos inseridos`)
