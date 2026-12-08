// Lab 10 — Multi-tenancy: coleção compartilhada com e sem filtro obrigatório, e banco por tenant.
// Execução: labs/_infra/run.sh labs/lab-10-multi-tenancy/scripts/tenancy.js

const raiz = db.getSiblingDB("aurora_lab10")
raiz.pedidos.drop()

const pedidos = Array.from({ length: 3000 }, (_, i) => ({
  tenantId: `loja-${i % 30}`,
  total: NumberDecimal("50.00"),
  criadoEm: new Date()
}))
raiz.pedidos.insertMany(pedidos)
raiz.pedidos.createIndex({ tenantId: 1, criadoEm: -1 })

// Repositório: toda leitura passa por aqui e recebe o tenant obrigatório
function repositorioPedidos(tenantId) {
  if (!tenantId) throw new Error("tenantId obrigatório")
  return {
    listar: (limite = 1000) => raiz.pedidos.find({ tenantId }).limit(limite).toArray()
  }
}

print("\n=== 1. Consulta sem filtro de tenant (vazamento) ===")
const relatorioSemFiltro = raiz.pedidos.find({ total: NumberDecimal("50.00") }).toArray()
const tenantsVistos = new Set(relatorioSemFiltro.map(d => d.tenantId))
print(`relatório sem filtro devolve ${relatorioSemFiltro.length} pedidos de ${tenantsVistos.size} lojas diferentes`)

print("\n=== 2. Repositório com tenant obrigatório ===")
const minhas = repositorioPedidos("loja-7").listar()
print(`repositório para loja-7: ${minhas.length} pedidos, lojas distintas: ${new Set(minhas.map(d => d.tenantId)).size}`)
try {
  repositorioPedidos(undefined)
} catch (erro) {
  print(`sem tenant, o repositório recusa: ${erro.message}`)
}

const N_BANCOS = parseInt(process.env.N_BANCOS || "40", 10)
print(`\n=== 3. Banco por tenant (${N_BANCOS} tenants de exemplo) ===`)
const inicio = Date.now()
for (let i = 0; i < N_BANCOS; i++) {
  const banco = db.getSiblingDB(`tenant_${i}`)
  banco.pedidos.insertOne({ total: NumberDecimal("50.00"), criadoEm: new Date() })
  banco.pedidos.createIndex({ criadoEm: -1 })
}
const tempoCriacao = Date.now() - inicio
const bancos = db.adminCommand({ listDatabases: 1, nameOnly: true }).databases
  .filter(b => b.name.startsWith("tenant_")).length
print(`criados ${bancos} bancos de tenant em ${tempoCriacao} ms`)

// Limpeza dos bancos de tenant usados no exemplo
for (let i = 0; i < N_BANCOS; i++) db.getSiblingDB(`tenant_${i}`).dropDatabase()
print("bancos de tenant removidos")
