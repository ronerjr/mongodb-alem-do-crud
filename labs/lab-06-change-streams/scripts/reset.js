const banco = db.getSiblingDB("aurora_lab06")
banco.pedidos.drop(); banco.processados.drop(); banco.checkpoint.drop()
print("lab-06 zerado")
