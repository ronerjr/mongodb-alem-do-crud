const banco = db.getSiblingDB("aurora_lab06")
print(`pedidos inseridos: ${banco.pedidos.countDocuments({})} | processados sem lacunas: ${banco.processados.countDocuments({})}`)
