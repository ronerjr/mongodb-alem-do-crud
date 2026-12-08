// Remove o banco do laboratório 16.
db.getSiblingDB("aurora_views").dropDatabase();
print("banco aurora_views removido");
