// Compara as formas de cache da leitura de um produto (capítulo 17).
// Mede latência sequencial, throughput com concorrência e precisão da expiração no Redis.
const { createClient } = require("redis");
const { MongoClient } = require("mongodb");

const N = parseInt(process.env.N || "3000", 10);             // leituras sequenciais por cenário
const CONC = parseInt(process.env.CONCORRENCIA || "50", 10); // clientes em paralelo
const LEIT = parseInt(process.env.LEITURAS || "200", 10);    // leituras por cliente
const PRODUTOS = 1000;

const mongo = new MongoClient("mongodb://mongo1:27017,mongo2:27017,mongo3:27017/?replicaSet=rs0");
const redis = createClient({ url: "redis://aurora-redis:6379" });

function pct(arr, p) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}
function ms(x) { return (x / 1e6).toFixed(3); }

(async () => {
  await mongo.connect();
  await redis.connect();
  const banco = mongo.db("aurora_cache");
  await banco.dropDatabase();

  // Dados: catálogo no MongoDB, cache TTL no MongoDB, cache em Redis e cache local no processo
  const produtos = banco.collection("produtos");
  const cacheMongo = banco.collection("cacheCatalogo");
  const docs = [];
  for (let i = 1; i <= PRODUTOS; i++) docs.push({ _id: i, nome: `Produto ${i}`, preco: 10 + i });
  await produtos.insertMany(docs);
  await cacheMongo.createIndex({ expiraEm: 1 }, { expireAfterSeconds: 0 });
  const ate = new Date(Date.now() + 600_000);
  await cacheMongo.insertMany(docs.map(d => ({ _id: `produto:${d._id}`, payload: d, expiraEm: ate })));
  await redis.flushAll();
  const local = new Map();
  for (const d of docs) {
    await redis.set(`produto:${d._id}`, JSON.stringify(d), { EX: 600 });
    local.set(d._id, d);
  }

  const ids = Array.from({ length: N }, () => 1 + Math.floor(Math.random() * PRODUTOS));
  const cenarios = {
    "MongoDB sem cache (catálogo)": async (id) => produtos.findOne({ _id: id }),
    "Cache TTL no MongoDB": async (id) => cacheMongo.findOne({ _id: `produto:${id}`, expiraEm: { $gt: new Date() } }),
    "Redis": async (id) => JSON.parse(await redis.get(`produto:${id}`)),
    "Cache local (Map)": async (id) => local.get(id),
  };

  console.log(`\n== Latência sequencial, ${N} leituras por cenário (ms) ==`);
  console.log("cenário                         p50      p95      p99");
  for (const [nome, fn] of Object.entries(cenarios)) {
    for (const id of ids.slice(0, 200)) await fn(id); // aquecimento
    const tempos = [];
    for (const id of ids) {
      const t0 = process.hrtime.bigint();
      await fn(id);
      tempos.push(Number(process.hrtime.bigint() - t0));
    }
    console.log(`${nome.padEnd(32)}${ms(pct(tempos, 50)).padStart(8)} ${ms(pct(tempos, 95)).padStart(8)} ${ms(pct(tempos, 99)).padStart(8)}`);
  }

  console.log(`\n== Throughput com ${CONC} clientes em paralelo, ${LEIT} leituras cada ==`);
  for (const nome of ["MongoDB sem cache (catálogo)", "Redis"]) {
    const fn = cenarios[nome];
    const t0 = Date.now();
    await Promise.all(Array.from({ length: CONC }, async () => {
      for (let i = 0; i < LEIT; i++) await fn(1 + Math.floor(Math.random() * PRODUTOS));
    }));
    const seg = (Date.now() - t0) / 1000;
    const total = CONC * LEIT;
    console.log(`${nome.padEnd(32)} ${(total / seg).toFixed(0).padStart(8)} leituras/s  (${seg.toFixed(2)} s)`);
  }

  console.log("\n== Precisão da expiração no Redis ==");
  await redis.set("chave-curta", "x", { PX: 1000 });
  const inicio = Date.now();
  while (await redis.exists("chave-curta")) await new Promise(r => setTimeout(r, 10));
  console.log(`chave com PX 1000 sumiu após ${Date.now() - inicio} ms`);
  console.log("(a expiração do TTL no MongoDB é medida no lab-03: pode levar dezenas de segundos)");

  await redis.quit();
  await mongo.close();
})().catch(e => { console.error("ERRO:", e); process.exit(1); });
