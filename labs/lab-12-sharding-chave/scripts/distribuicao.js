// Compara três chaves de shard com o mesmo volume de pedidos.
// MODO: monotonica (criadoEm) | composta (tenantId + criadoEm) | hash (_id com hash)
const MODO = process.env.MODO || "composta";
const N = parseInt(process.env.N || "60000", 10);
const LOTE = parseInt(process.env.LOTE || "10000", 10);
const NOME = "aurora_shard";
const colecao = `${NOME}.pedidos`;

const chaves = {
  monotonica: { criadoEm: 1 },
  composta: { tenantId: 1, criadoEm: 1 },
  hash: { _id: "hashed" },
};
if (!chaves[MODO]) throw new Error(`MODO inválido: ${MODO}`);

const admin = db.getSiblingDB("admin");
const banco = db.getSiblingDB(NOME);
banco.dropDatabase();
admin.runCommand({ enableSharding: NOME });
banco.pedidos.createIndex({ tenantId: 1, criadoEm: -1 }); // índice de consulta por loja, em todos os modos
sh.shardCollection(colecao, chaves[MODO]);

// Distribuição por shard, lida com $collStats (uma linha por shard)
function chunksDaColecao() {
  const cfg = db.getSiblingDB("config");
  const meta = cfg.collections.findOne({ _id: colecao });
  return cfg.chunks.aggregate([
    { $match: { uuid: meta.uuid } },
    { $group: { _id: "$shard", chunks: { $sum: 1 } } },
  ]).toArray();
}

function distribuicao() {
  const linhas = banco.pedidos.aggregate([{ $collStats: { count: {} } }]).toArray();
  const mapa = {};
  for (const l of linhas) mapa[l.shard] = l.count.count || l.count;
  return mapa;
}

const base = Date.now() - 86400000;
const lotes = Math.ceil(N / LOTE);
print(`\n=== modo ${MODO}, chave ${JSON.stringify(chaves[MODO])}, ${N} pedidos em ${lotes} lotes ===`);
for (let b = 0; b < lotes; b++) {
  const docs = [];
  for (let i = b * LOTE; i < Math.min(N, (b + 1) * LOTE); i++) {
    docs.push({ tenantId: `loja-${i % 50}`, criadoEm: new Date(base + i * 1000), total: NumberDecimal("50.00"), status: "pago" });
  }
  banco.pedidos.insertMany(docs);
  sleep(20000); // dá tempo para o auto-split e para o balanceador
  const d = distribuicao();
  const total = Object.values(d).reduce((a, b2) => a + b2, 0);
  const maior = Math.max(...Object.values(d));
  const ch = chunksDaColecao().map(c => `${c._id}=${c.chunks}`).join(" ");
  print(`lote ${b + 1}: docs ${Object.entries(d).map(([k, v]) => `${k}=${v}`).join(" ")} | maior fatia ${(100 * maior / total).toFixed(0)}% | chunks ${ch}`);
}

// Espera o balanceador reduzir migrações pendentes
sleep(30000);
print("chunks por shard (final): " + chunksDaColecao().map(c => `${c._id}=${c.chunks}`).join(" "));

// Roteamento: quantos shards uma consulta por loja toca
const plano = banco.pedidos.find({ tenantId: "loja-7" }).sort({ criadoEm: -1 }).limit(20).explain("executionStats");
const shardsTocados = new Set(JSON.stringify(plano).match(/"shardName":"(sh\d)"/g) || []);
const txt = JSON.stringify(plano);
const scatter = txt.includes("SHARD_MERGE") ? "scatter-gather (SHARD_MERGE)" : "direcionada";
const nomes = [...new Set((txt.match(/sh[12]/g) || []))].sort();
print(`consulta da loja-7: ${scatter}; shards envolvidos: ${nomes.length} (${nomes.join(", ")})`);
print(`documentos conferidos: ${banco.pedidos.countDocuments({})} de ${N}`);
