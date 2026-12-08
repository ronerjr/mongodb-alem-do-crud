// Três formas de servir o painel de receita por loja (capítulo 18):
// view comum, view materializada por job e coleção de leitura atualizada por evento.
const banco = db.getSiblingDB("aurora_views");
banco.dropDatabase();
const pedidos = banco.pedidos;
const N = parseInt(process.env.N || "100000", 10);
const LEITURAS = 300;

// Dados: 50 lojas, status variados
const lote = [];
for (let i = 0; i < N; i++) {
  lote.push({ tenantId: `loja-${i % 50}`, status: ["pago", "enviado", "entregue", "cancelado"][Math.floor(i / 50) % 4], total: NumberDecimal(String(50 + (i % 100))) });
  if (lote.length === 5000) { pedidos.insertMany(lote); lote.length = 0; }
}
if (lote.length) pedidos.insertMany(lote);
pedidos.createIndex({ tenantId: 1, status: 1 });

// 1) View comum: o pipeline roda a cada leitura
const pipelinePainel = [
  { $match: { status: { $in: ["pago", "enviado", "entregue"] } } },
  { $group: { _id: "$tenantId", receita: { $sum: "$total" }, pedidos: { $sum: 1 } } },
];
banco.createView("painelView", "pedidos", pipelinePainel);

// 2) View materializada: um job grava o resultado em painelMat
const jobMaterializado = () => {
  const t0 = Date.now();
  pedidos.aggregate([...pipelinePainel, { $merge: { into: "painelMat", on: "_id", whenMatched: "replace", whenNotMatched: "insert" } }]).toArray();
  return Date.now() - t0;
};
const tJob = jobMaterializado();

// 3) Coleção de leitura por evento: cada pedido novo atualiza o painel
const painelEv = banco.painelEv;
painelEv.insertMany(banco.painelMat.find().toArray().map(d => ({ _id: d._id, receita: d.receita, pedidos: d.pedidos })));

const lojas = Array.from({ length: LEITURAS }, (_, i) => `loja-${i % 50}`);
function medir(fn) {
  for (let i = 0; i < 20; i++) fn(lojas[i]); // aquecimento
  const tempos = [];
  for (const l of lojas) { const t0 = process.hrtime.bigint(); fn(l); tempos.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  tempos.sort((a, b) => a - b);
  return { p50: tempos[Math.floor(tempos.length * 0.5)], p95: tempos[Math.floor(tempos.length * 0.95)] };
}

print(`\n== Leitura do painel de uma loja (${LEITURAS} leituras, ms) ==`);
const lv = medir(l => banco.painelView.find({ _id: l }).toArray());
const lm = medir(l => banco.painelMat.findOne({ _id: l }));
const le = medir(l => painelEv.findOne({ _id: l }));
print(`view comum               p50 ${lv.p50.toFixed(3)}  p95 ${lv.p95.toFixed(3)}`);
print(`view materializada      p50 ${lm.p50.toFixed(3)}  p95 ${lm.p95.toFixed(3)}  (job levou ${tJob} ms para ${N} pedidos)`);
print(`coleção por evento      p50 ${le.p50.toFixed(3)}  p95 ${le.p95.toFixed(3)}`);

// Custo da escrita: mesmo método (insertOne) com e sem a atualização do painel
const M = 2000;
const novos = Array.from({ length: M }, (_, i) => ({ tenantId: `loja-${i % 50}`, status: "pago", total: NumberDecimal("60") }));
let t0 = Date.now();
for (const p of novos) pedidos.insertOne(p);
const tSimples = Date.now() - t0;
const novos2 = Array.from({ length: M }, (_, i) => ({ tenantId: `loja-${i % 50}`, status: "pago", total: NumberDecimal("60") }));
t0 = Date.now();
for (const p of novos2) {
  pedidos.insertOne(p);
  painelEv.updateOne({ _id: p.tenantId }, { $inc: { receita: 60, pedidos: 1 } });
}
const tComEvento = Date.now() - t0;
print(`\n== Custo de escrita, ${M} pedidos (insertOne) ==`);
print(`só o pedido: ${tSimples} ms  |  pedido + atualização do painel por evento: ${tComEvento} ms`);

// Defasagem: 500 pedidos novos para loja-0, pelo caminho que atualiza o painel por evento
const novos3 = Array.from({ length: 500 }, () => ({ tenantId: "loja-0", status: "pago", total: NumberDecimal("100") }));
for (const p of novos3) {
  pedidos.insertOne(p);
  painelEv.updateOne({ _id: p.tenantId }, { $inc: { receita: 100, pedidos: 1 } });
}
const realAgora = pedidos.countDocuments({ tenantId: "loja-0", status: { $in: ["pago", "enviado", "entregue"] } });
const materializadoAntes = banco.painelMat.findOne({ _id: "loja-0" }).pedidos;
const eventoAgora = painelEv.findOne({ _id: "loja-0" }).pedidos;
print(`\n== Defasagem logo após 500 pedidos novos para loja-0 ==`);
print(`contagem real: ${realAgora} | coleção por evento: ${eventoAgora} | view materializada: ${materializadoAntes}`);
jobMaterializado();
print(`depois de rodar o job, a view materializada mostra ${banco.painelMat.findOne({ _id: "loja-0" }).pedidos}`);
