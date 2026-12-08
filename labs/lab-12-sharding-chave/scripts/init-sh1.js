try {
  rs.status();
  print("sh1: replica set já iniciado");
} catch (e) {
  rs.initiate({ _id: "sh1", members: [{ _id: 0, host: "sh1:27017" }] });
  while (!db.isMaster().ismaster) sleep(500);
  print("sh1: primário pronto");
}
