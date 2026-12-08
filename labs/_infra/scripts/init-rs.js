// Inicializa o replica set rs0 com três membros. Executar uma vez.
// Uso: labs/_infra/run.sh labs/_infra/scripts/init-rs.js (com MONGO_URI apontando para mongo1 direto)
rs.initiate({
  _id: "rs0",
  members: [
    { _id: 0, host: "mongo1:27017" },
    { _id: 1, host: "mongo2:27017" },
    { _id: 2, host: "mongo3:27017" }
  ]
})

// Aguarda eleição de primário
let estado
for (let i = 0; i < 60; i++) {
  estado = rs.status()
  if (estado.members && estado.members.some(m => m.stateStr === "PRIMARY")) break
  sleep(1000)
}
print(`primário: ${estado.members.find(m => m.stateStr === "PRIMARY")?.name}`)
