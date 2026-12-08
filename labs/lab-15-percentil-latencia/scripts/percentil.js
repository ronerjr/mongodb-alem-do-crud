// Mede a latência de um painel real e mostra por que a média esconde a cauda (capítulo 29).
// Dados: uma loja grande (muitos pedidos) e 149 lojas pequenas. O painel consulta por loja.
const NOME = "aurora_percentil";
const banco = db.getSiblingDB(NOME);
const REQS = parseInt(process.env.REQS || "3000", 10);
const PEQUENO_PCT = 0.95; // 95% das requisições são de lojas pequenas

if (process.env.SEED !== "nao") {
  banco.dropDatabase();
  const pedidos = banco.pedidos;
  pedidos.createIndex({ tenantId: 1, status: 1 });
  const lote = [];
  const agora = Date.now();
  for (let i = 0; i < 300000; i++) {
    // metade dos pedidos é de uma loja só; o resto se divide entre 149 lojas
    const tenantId = i < 150000 ? "loja-grande" : `loja-${(i % 149) + 1}`;
    lote.push({ tenantId, status: ["pago", "enviado", "entregue"][i % 3], total: 50 + (i % 100), criadoEm: new Date(agora - i * 60000) });
    if (lote.length === 5000) { pedidos.insertMany(lote); lote.length = 0; }
  }
  if (lote.length) pedidos.insertMany(lote);
  print(`seed: ${pedidos.countDocuments()} pedidos`);
}

const painel = (tenantId) => banco.pedidos.aggregate([
  { $match: { tenantId, status: "pago" } },
  { $group: { _id: null, receita: { $sum: "$total" }, pedidos: { $sum: 1 } } },
]).toArray();

// aquecimento
for (let i = 0; i < 50; i++) painel("loja-grande") && painel("loja-7");

const metricas = banco.metricas;
metricas.deleteMany({});
for (let r = 0; r < REQS; r++) {
  const tipo = Math.random() < PEQUENO_PCT ? "loja-pequena" : "loja-grande";
  const tenantId = tipo === "loja-grande" ? "loja-grande" : `loja-${1 + Math.floor(Math.random() * 149)}`;
  const t0 = Date.now();
  painel(tenantId);
  const dur = Date.now() - t0;
  metricas.insertOne({ operacao: "painel-lojista", tipo, duracaoMs: dur });
}

const [linha] = metricas.aggregate([
  { $group: {
      _id: "$operacao",
      media: { $avg: "$duracaoMs" },
      p50: { $percentile: { input: "$duracaoMs", p: [0.5], method: "approximate" } },
      p95: { $percentile: { input: "$duracaoMs", p: [0.95], method: "approximate" } },
      p99: { $percentile: { input: "$duracaoMs", p: [0.99], method: "approximate" } },
  } },
]).toArray();
print("\n== Painel do lojista, latência em ms (todas as requisições) ==");
print(`média ${linha.media.toFixed(1)} | p50 ${linha.p50[0]} | p95 ${linha.p95[0]} | p99 ${linha.p99[0]}`);

const porTipo = metricas.aggregate([
  { $group: { _id: "$tipo", n: { $sum: 1 }, media: { $avg: "$duracaoMs" }, p95: { $percentile: { input: "$duracaoMs", p: [0.95], method: "approximate" } } } },
  { $sort: { _id: 1 } },
]).toArray();
print("\n== Por tipo de loja ==");
for (const t of porTipo) print(`${t._id.padEnd(14)} n=${String(t.n).padStart(5)}  média ${t.media.toFixed(1)} ms  p95 ${t.p95[0]} ms`);

const lentas = metricas.countDocuments({ duracaoMs: { $gt: 3 * linha.p50[0] } });
print(`\nrequisições acima de 3x a mediana: ${lentas} de ${REQS}`);
