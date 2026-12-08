// Lab 11 — Outbox e idempotência: o evento é gravado junto com o pedido, e o consumidor ignora repetições.
// FASE: criar | publicar | consumir | conferir
// criar: grava pedidos e eventos na mesma transação (com falhas simuladas em 10% das transações)
// publicar: copia eventos pendentes para a fila (simula reentrega: publica alguns duas vezes)
// consumir: aplica cada evento uma vez (índice único em eventoId)
const FASE = process.env.FASE || "criar"
const N = parseInt(process.env.N || "500", 10)
const banco = db.getSiblingDB("aurora_lab11")

if (FASE === "criar") {
  banco.pedidos.drop(); banco.outbox.drop(); banco.fila.drop(); banco.processados.drop(); banco.efeitos.drop()
  banco.outbox.createIndex({ publicadoEm: 1 })
  banco.processados.createIndex({ eventoId: 1 }, { unique: true })
  let falhas = 0
  for (let i = 0; i < N; i++) {
    const sessao = db.getMongo().startSession()
    try {
      sessao.withTransaction(() => {
        const b = sessao.getDatabase("aurora_lab11")
        b.pedidos.insertOne({ _id: `pedido-${i}`, total: NumberDecimal("99.90") })
        b.outbox.insertOne({ _id: `evt-${i}`, tipo: "pedido.pago", pedidoId: `pedido-${i}`, publicadoEm: null })
        // Falha simulada depois das escritas: a transação inteira deve ser desfeita
        if (i % 10 === 9) throw new Error("falha simulada")
      })
    } catch (erro) {
      falhas++
    } finally {
      sessao.endSession()
    }
  }
  print(`criar: pedidos=${banco.pedidos.countDocuments({})} eventos=${banco.outbox.countDocuments({})} falhas_simuladas=${falhas}`)
  print("Cada falha desfez pedido e evento juntos: nunca há evento sem pedido.")
}

if (FASE === "publicar") {
  // Publicador: lê pendentes, envia para a fila e marca como publicado.
  // Simula falha: os primeiros 20 eventos são publicados duas vezes (reentrega).
  const pendentes = banco.outbox.find({ publicadoEm: null }).toArray()
  let enviados = 0
  for (const evento of pendentes) {
    // Mensagem da fila tem _id próprio; o evento de origem vai em eventoId
    const mensagem = { eventoId: evento._id, pedidoId: evento.pedidoId, tipo: evento.tipo }
    banco.fila.insertOne(mensagem)
    enviados++
    if (enviados <= 20) banco.fila.insertOne({ ...mensagem }) // reentrega: nova mensagem, mesmo evento
    banco.outbox.updateOne({ _id: evento._id }, { $set: { publicadoEm: new Date() } })
  }
  print(`publicar: ${enviados} eventos enviados à fila, com 20 reentregas (fila tem ${banco.fila.countDocuments({})} mensagens)`)
}

if (FASE === "consumir") {
  // Consumidor idempotente: a segunda entrega do mesmo evento não aplica o efeito de novo
  let aplicados = 0
  let ignorados = 0
  for (const msg of banco.fila.find().toArray()) {
    try {
      banco.processados.insertOne({ eventoId: msg.eventoId })
      banco.efeitos.insertOne({ pedidoId: msg.pedidoId, efeito: "email-enviado" })
      aplicados++
    } catch (erro) {
      if (erro.code === 11000) ignorados++ // chave duplicada: já processado
      else throw erro
    }
  }
  print(`consumir: aplicados=${aplicados} ignorados_por_repeticao=${ignorados}`)
}

if (FASE === "conferir") {
  const pedidos = banco.pedidos.countDocuments({})
  const efeitos = banco.efeitos.countDocuments({})
  const duplicados = banco.efeitos.aggregate([
    { $group: { _id: "$pedidoId", n: { $sum: 1 } } },
    { $match: { n: { $gt: 1 } } }
  ]).toArray().length
  print(`pedidos=${pedidos} efeitos=${efeitos} pedidos_com_efeito_duplicado=${duplicados}`)
  print(pedidos === efeitos && duplicados === 0 ? "CONSISTENTE: um efeito por pedido" : "INCONSISTENTE")
}
