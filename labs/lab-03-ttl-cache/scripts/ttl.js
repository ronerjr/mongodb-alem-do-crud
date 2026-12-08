// Lab 03 — TTL collection: remoção não é imediata, e a leitura precisa filtrar a validade.
// Execução: labs/_infra/run.sh labs/lab-03-ttl-cache/scripts/ttl.js

const banco = db.getSiblingDB("aurora_lab03")
banco.cache.drop()
banco.cache.createIndex({ expiraEm: 1 }, { expireAfterSeconds: 0, name: "ttl_expiraEm" })

// Dez entradas que já vencem, e dez que vencem daqui a uma hora
const agora = Date.now()
const docs = []
for (let i = 0; i < 10; i++) {
  docs.push({ _id: `vencido-${i}`, payload: { valor: i }, expiraEm: new Date(agora - 60 * 1000) })
  docs.push({ _id: `valido-${i}`, payload: { valor: i }, expiraEm: new Date(agora + 60 * 60 * 1000) })
}
banco.cache.insertMany(docs)

// Leitura correta: só o que ainda não venceu, independentemente do TTL ter rodado
const leituraCorreta = () => banco.cache.countDocuments({ expiraEm: { $gt: new Date() } })
// Leitura ingênua: conta tudo que ainda existe fisicamente
const fisicos = () => banco.cache.countDocuments({})

print(`logo após inserir -> físicos: ${fisicos()} | válidos pela leitura correta: ${leituraCorreta()}`)

// Espera até o monitor de TTL rodar (documentado: a cada 60 segundos)
const inicio = Date.now()
let removidoEm = null
while (Date.now() - inicio < 150 * 1000) {
  sleep(5000)
  const f = fisicos()
  if (removidoEm === null && f <= 10) {
    removidoEm = Math.round((Date.now() - inicio) / 1000)
  }
  if (removidoEm !== null) break
}

print(`após ${Math.round((Date.now() - inicio) / 1000)} s -> físicos: ${fisicos()} | válidos: ${leituraCorreta()}`)
if (removidoEm !== null) {
  print(`os vencidos saíram do disco aproximadamente ${removidoEm} s depois da inserção`)
} else {
  print("os vencidos ainda não saíram; aumente o tempo de espera e rode de novo")
}
