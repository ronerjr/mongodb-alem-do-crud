// Zera o contador usado pelo Lab 05.
const colecao = db.getSiblingDB("aurora_lab05").estoque
colecao.drop()
colecao.insertOne({ _id: "sku-1", quantidade: 0, versao: 0 })
print("contador zerado")
