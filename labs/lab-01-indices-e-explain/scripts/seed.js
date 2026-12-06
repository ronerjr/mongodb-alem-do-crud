// Gera 1.000.000 de pedidos fictícios para o Lab 01.
// Execução: mongosh --quiet /scripts/seed.js

const alvo = db.getSiblingDB("aurora_lab01");
alvo.pedidos.drop();

const status = ["pendente", "pago", "enviado", "entregue", "cancelado"];
const tenants = Array.from({ length: 200 }, (_, i) => `loja-${i}`);
const UM_ANO_MS = 365 * 24 * 60 * 60 * 1000;
const TOTAL = 1000000;
const LOTE = 5000;

let lote = [];
for (let i = 0; i < TOTAL; i++) {
  lote.push({
    tenantId: tenants[Math.floor(Math.random() * tenants.length)],
    status: status[Math.floor(Math.random() * status.length)],
    criadoEm: new Date(Date.now() - Math.floor(Math.random() * UM_ANO_MS)),
    total: NumberDecimal((Math.round(Math.random() * 50000) / 100).toFixed(2))
  });

  if (lote.length === LOTE) {
    alvo.pedidos.insertMany(lote, { ordered: false });
    lote = [];
  }
}

if (lote.length > 0) {
  alvo.pedidos.insertMany(lote, { ordered: false });
}

print(`Documentos inseridos: ${alvo.pedidos.countDocuments()}`);
