// Lab 04 — Busca: regex sem índice, índice de texto com tenant e tolerância a erro de digitação.
// Execução: labs/_infra/run.sh labs/lab-04-busca/scripts/busca.js

const banco = db.getSiblingDB("aurora_lab04")
banco.produtos.drop()

const palavras = ["camiseta", "calça", "tênis", "jaqueta", "boné", "meia", "bermuda", "vestido", "blusa", "short"]
const cores = ["preta", "branca", "azul", "vermelha", "verde", "cinza"]
const tenants = Array.from({ length: 100 }, (_, i) => `loja-${i}`)

const lote = []
for (let i = 0; i < 200000; i++) {
  const p = palavras[i % palavras.length]
  const c = cores[i % cores.length]
  lote.push({
    tenantId: tenants[i % tenants.length],
    nome: `${p} ${c} ${i % 50}`,
    descricao: `${p} de algodão, modelo ${i % 200}, cor ${c}`
  })
  if (lote.length === 5000) { banco.produtos.insertMany(lote); lote.length = 0 }
}
if (lote.length) banco.produtos.insertMany(lote)

function medir(rotulo, fn) {
  const inicio = Date.now()
  const r = fn()
  print(`${rotulo}: ${Date.now() - inicio} ms, ${r.length} resultados`)
}

print("\n=== 1. Regex sem índice (varredura) ===")
medir("regex /camiseta/i", () => banco.produtos.find({ nome: /camiseta/i }).toArray())

print("\n=== 2. Mesmo filtro com regex ancorada e índice ===")
banco.produtos.createIndex({ nome: 1 }, { name: "nome_1" })
medir("regex /^camiseta/ com índice", () => banco.produtos.find({ nome: /^camiseta/ }).toArray())

print("\n=== 3. Índice de texto composto com tenantId ===")
banco.produtos.createIndex(
  { tenantId: 1, nome: "text", descricao: "text" },
  { weights: { nome: 10, descricao: 2 }, default_language: "portuguese", name: "busca_produtos" }
)

try {
  banco.produtos.find({ $text: { $search: "camiseta" } }).limit(5).toArray()
  print("busca sem tenantId: funcionou (inesperado para índice composto)")
} catch (erro) {
  print(`busca sem tenantId falhou, como esperado: ${erro.message.slice(0, 110)}`)
}

medir("texto com tenantId", () =>
  banco.produtos.find({ tenantId: "loja-0", $text: { $search: "camiseta" } }, { score: { $meta: "textScore" } })
    .sort({ score: { $meta: "textScore" } }).limit(20).toArray())

print("\n=== 4. Erro de digitação ===")
medir("texto 'camisera' (sem tolerância)", () =>
  banco.produtos.find({ tenantId: "loja-0", $text: { $search: "camisera" } }).toArray())
medir("regex /camisera/i (sem tolerância)", () =>
  banco.produtos.find({ tenantId: "loja-0", nome: /camisera/i }).toArray())
print("Sem Atlas Search, não há tolerância a erro de digitação. Veja o capítulo 4 e o README deste lab.")
