// Registra os dois shards no mongos e ajusta o tamanho do chunk para o lab.
// Chunks de 1 MB fazem o balanceador dividir e mover dados com volume pequeno.
for (const alvo of ["sh1/sh1:27017", "sh2/sh2:27017"]) {
  const r = sh.addShard(alvo);
  print(`addShard ${alvo}: ${r.ok === 1 ? "ok" : JSON.stringify(r)}`);
}
db.getSiblingDB("config").settings.updateOne({ _id: "chunksize" }, { $set: { value: 1 } }, { upsert: true });
print("chunksize = 1 MB");
