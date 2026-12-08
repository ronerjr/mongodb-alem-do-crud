// Outbox com broker real (RabbitMQ). Fases: criar | publicar | consumir | conferir.
// Cada fase é um processo separado, para simular quedas entre as etapas.
const { MongoClient } = require("mongodb");
const amqp = require("amqplib");

const FASE = process.env.FASE;
const N = parseInt(process.env.N || "500", 10);
const CRASH_PUBLICA = parseInt(process.env.CRASH_PUBLICA || "23", 10); // 1 a cada X eventos fica sem marca
const CRASH_CONSUMO = parseInt(process.env.CRASH_CONSUMO || "100", 10); // consumidor cai após N processamentos
const URI_M = "mongodb://mongo1:27017,mongo2:27017,mongo3:27017/?replicaSet=rs0";
const URI_R = "amqp://guest:guest@rabbitmq:5672";
const FILA = "pedidos.pagos";

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function conectar(url, tentativas = 60) {
  for (let i = 0; i < tentativas; i++) {
    try { return await amqp.connect(url); } catch (e) { await sleep(1000); }
  }
  throw new Error("RabbitMQ não respondeu");
}

(async () => {
  const mongo = new MongoClient(URI_M);
  await mongo.connect();
  const db = mongo.db("aurora_broker");
  const pedidos = db.collection("pedidos");
  const outbox = db.collection("outbox");
  const processados = db.collection("processados");
  const efeitos = db.collection("efeitos");
  const estatisticas = db.collection("estatisticas");

  if (FASE === "criar") {
    await db.dropDatabase();
    await outbox.createIndex({ eventoId: 1 }, { unique: true });
    await processados.createIndex({ eventoId: 1 }, { unique: true });
    await efeitos.createIndex({ pedidoId: 1 }, { unique: true }); // um efeito por pedido
    const limpeza = await conectar(URI_R);
    const canal = await limpeza.createChannel();
    await canal.assertQueue(FILA, { durable: true });
    await canal.purgeQueue(FILA);
    await limpeza.close();
    let falhas = 0;
    for (let i = 0; i < N; i++) {
      const session = mongo.startSession();
      try {
        await session.withTransaction(async () => {
          await pedidos.insertOne({ _id: `p-${i}`, tenantId: "loja-42", total: 159.8 }, { session });
          await outbox.insertOne({ eventoId: `e-${i}`, pedidoId: `p-${i}`, tipo: "pedido.pago", publicadoEm: null }, { session });
          if (i % 10 === 3) throw new Error("falha simulada depois das escritas");
        });
      } catch (e) { falhas++; }
      await session.endSession();
    }
    console.log(`criar: ${N} tentativas, ${falhas} falhas, ${await pedidos.countDocuments()} pedidos, ${await outbox.countDocuments()} eventos`);
  }

  if (FASE === "publicar") {
    const conn = await conectar(URI_R);
    const ch = await conn.createConfirmChannel();
    await ch.assertQueue(FILA, { durable: true });
    const pendentes = await outbox.find({ publicadoEm: null }).sort({ eventoId: 1 }).toArray();
    let publicados = 0, semMarca = 0;
    for (let k = 0; k < pendentes.length; k++) {
      const ev = pendentes[k];
      ch.sendToQueue(FILA, Buffer.from(JSON.stringify({ eventoId: ev.eventoId, pedidoId: ev.pedidoId, tipo: ev.tipo })),
        { persistent: true, messageId: ev.eventoId });
      await ch.waitForConfirms(); // o broker confirmou que recebeu a mensagem
      publicados++;
      if (CRASH_PUBLICA > 0 && k % CRASH_PUBLICA === 5) { semMarca++; continue; } // queda simulada antes de marcar
      await outbox.updateOne({ _id: ev._id }, { $set: { publicadoEm: new Date() } });
    }
    const info = await ch.checkQueue(FILA);
    console.log(`publicar: ${publicados} enviados, ${semMarca} sem marca (queda simulada), fila com ${info.messageCount} mensagens`);
    await conn.close();
  }

  if (FASE === "consumir") {
    const conn = await conectar(URI_R);
    const ch = await conn.createConfirmChannel();
    await ch.assertQueue(FILA, { durable: true });
    ch.prefetch(10);
    let recebidos = 0, aplicados = 0, ignorados = 0, reentregas = 0;
    let ociosidade = null;
    let caiu = false; // depois da queda, o consumidor não processa nem confirma mais nada
    const fim = new Promise((resolve) => {
      const terminar = async (motivo) => {
        await estatisticas.insertOne({ fase: "consumir", motivo, recebidos, aplicados, ignorados, reentregas, em: new Date() });
        resolve(motivo);
      };
      const reiniciarOciosidade = () => {
        clearTimeout(ociosidade);
        ociosidade = setTimeout(() => terminar("fila vazia"), 3000);
      };
      ch.consume(FILA, async (msg) => {
        if (!msg) return;
        if (caiu) return;
        const n = ++recebidos; // número local desta entrega, independente de outros callbacks em voo
        if (msg.fields.redelivered) reentregas++;
        reiniciarOciosidade();
        const ev = JSON.parse(msg.content.toString());
        try {
          await processados.insertOne({ eventoId: ev.eventoId, em: new Date() }); // idempotência
          await efeitos.insertOne({ pedidoId: ev.pedidoId, eventoId: ev.eventoId });
          aplicados++;
        } catch (e) {
          if (e.code === 11000) ignorados++; else throw e;
        }
        if (caiu) return;
        if (CRASH_CONSUMO > 0 && n === CRASH_CONSUMO + 1) {
          // queda depois de processar e antes de confirmar: o broker reentrega
          caiu = true;
          clearTimeout(ociosidade);
          await terminar(`queda após ${CRASH_CONSUMO} confirmações`);
          conn.close().catch(() => {}); // sem ack: o broker devolve as mensagens não confirmadas à fila
          return;
        }
        ch.ack(msg);
      });
      reiniciarOciosidade();
    });
    const motivo = await fim;
    console.log(`consumir (${motivo}): recebidos ${recebidos}, aplicados ${aplicados}, ignorados ${ignorados}, reentregas ${reentregas}`);
    try { await conn.close(); } catch (e) {}
  }

  if (FASE === "conferir") {
    const pedidosN = await pedidos.countDocuments();
    const publicadosN = await outbox.countDocuments({ publicadoEm: { $ne: null } });
    const efeitosN = await efeitos.countDocuments();
    const efeitosDistintos = (await efeitos.aggregate([{ $group: { _id: "$pedidoId" } }]).toArray()).length;
    const processadosN = await processados.countDocuments();
    const conn = await conectar(URI_R);
    const ch = await conn.createChannel();
    const fila = await ch.checkQueue(FILA);
    console.log(`conferir: pedidos ${pedidosN}, eventos marcados ${publicadosN}, processados ${processadosN}, efeitos ${efeitosN} (distintos ${efeitosDistintos}), fila ${fila.messageCount}`);
    const ok = pedidosN === efeitosN && efeitosN === efeitosDistintos && processadosN === efeitosN && fila.messageCount === 0;
    console.log(ok ? "CONSISTENTE: um efeito por pedido, nenhuma mensagem pendente" : "INCONSISTENTE");
    await conn.close();
  }

  await mongo.close();
  process.exit(0);
})().catch(e => { console.error("ERRO:", e.message); process.exit(1); });
