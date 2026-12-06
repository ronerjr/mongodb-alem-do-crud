// Compara planos e custos da mesma consulta em quatro cenários.
// Execução: mongosh --quiet /scripts/explain.js

const alvo = db.getSiblingDB("aurora_lab01");
const colecao = alvo.pedidos;

// Nomes de estágios do plano, do mais externo ao mais interno.
function cadeiaDeEstagios(plano) {
  const nomes = [];
  let estagio = plano;
  while (estagio) {
    nomes.push(estagio.stage);
    estagio = estagio.inputStage;
  }
  return nomes.join(" > ");
}

function medir(rotulo, filtro, ordenacao) {
  const explicacao = colecao
    .find(filtro)
    .sort(ordenacao)
    .limit(20)
    .explain("executionStats");

  const stats = explicacao.executionStats;
  console.log(`\n=== ${rotulo} ===`);
  console.log(`Plano:            ${cadeiaDeEstagios(explicacao.queryPlanner.winningPlan)}`);
  console.log(`Docs examinados:  ${stats.totalDocsExamined}`);
  console.log(`Chaves de índice: ${stats.totalKeysExamined}`);
  console.log(`Devolvidos:       ${stats.nReturned}`);
  console.log(`Tempo (ms):       ${stats.executionTimeMillis}`);
}

// Garante um ponto de partida limpo: só o índice de _id.
colecao.dropIndexes();

const filtroCompleto = { tenantId: "loja-42", status: "pago" };
const filtroSemStatus = { tenantId: "loja-42" };
const ordenacao = { criadoEm: -1 };

medir("A. Sem índice além de _id", filtroCompleto, ordenacao);

colecao.createIndex(
  { tenantId: 1, status: 1, criadoEm: -1 },
  { name: "tenant_status_criado" }
);
medir("B. Índice ESR: igualdade, igualdade, ordenação", filtroCompleto, ordenacao);
medir("C. Mesmo índice, consulta sem status", filtroSemStatus, ordenacao);

colecao.createIndex(
  { tenantId: 1, criadoEm: -1 },
  { name: "tenant_criado" }
);
medir("D. Índice ajustado para a consulta sem status", filtroSemStatus, ordenacao);
