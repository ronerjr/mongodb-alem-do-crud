// Inicia o replica set do config server, com o nome do serviço do Docker como host.
try {
  rs.status();
  print("cfg: replica set já iniciado");
} catch (e) {
  rs.initiate({ _id: "cfg", configsvr: true, members: [{ _id: 0, host: "cfg:27017" }] });
  while (!db.isMaster().ismaster) sleep(500);
  print("cfg: primário pronto");
}
