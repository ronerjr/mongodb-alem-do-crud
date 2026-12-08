// Remove os bancos tenant_* criados pelo exemplo (apenas os desse laboratório).
const bancos = db.adminCommand({ listDatabases: 1, nameOnly: true }).databases.map(b => b.name)
let removidos = 0
for (const nome of bancos) {
  if (nome.startsWith("tenant_")) { db.getSiblingDB(nome).dropDatabase(); removidos++ }
}
print(`bancos tenant_* removidos: ${removidos}`)
