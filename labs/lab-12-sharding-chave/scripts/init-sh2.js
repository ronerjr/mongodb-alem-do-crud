try {
  rs.status();
  print("sh2: replica set já iniciado");
} catch (e) {
  rs.initiate({ _id: "sh2", members: [{ _id: 0, host: "sh2:27017" }] });
  while (!db.isMaster().ismaster) sleep(500);
  print("sh2: primário pronto");
}
