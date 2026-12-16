# Mapa de leitura por perfil

O guia tem 34 capítulos e foi escrito para ser lido em ordem. Quem tem pouco tempo pode seguir uma trilha pelo seu papel. Os capítulos dentro de cada trilha estão na ordem sugerida.

## Arquiteto ou tech lead

Quer decidir o modelo, a topologia e o custo, e registrar essas decisões.

1. Cap. 0 e cap. 1: relacional ou documento, e o que o MongoDB resolve bem
2. Cap. 2 e cap. 16: embed x reference
3. Cap. 5 e cap. 24: cargas separadas e multi-tenancy
4. Cap. 14 e cap. 15: monólito, microsserviços e dono do dado
5. Cap. 18 e cap. 19: views, change streams e outbox
6. Cap. 21: consistência por operação
7. Cap. 22 e cap. 26: sharding e o que adiar
8. Cap. 27, cap. 31 e cap. 32: reversibilidade, custo e governança
9. Cap. 34: da decisão à RFC

## Desenvolvedor de backend

Quer escrever consultas, modelar documentos e não quebrar produção.

1. Cap. 2: modelo de documento
2. Cap. 6 e cap. 7: índices e `explain`
3. Cap. 9: transações e concorrência
4. Cap. 19 e cap. 20: efeitos assíncronos e idempotência
5. Cap. 21: leituras e escritas
6. Cap. 28: mudar o schema sem downtime
7. Cap. 25: escolha de identificadores

Labs recomendados: lab-01, lab-02, lab-05, lab-11.

## DBA, SRE ou plantão

Quer operar o cluster com segurança e saber quando ele está doente.

1. Cap. 10: segurança em camadas
2. Cap. 11: backup e restauração testada
3. Cap. 12: conexões, cache e replicação
4. Cap. 7: profiler e consultas lentas
5. Cap. 29: métricas com percentil
6. Cap. 30: ambiente gerenciado
7. Cap. 33: capacidade e ambientes de teste

Labs recomendados: lab-07, lab-08, lab-09.

## Produto ou gestor

Quer entender o custo das escolhas e o que pode ser adiado, sem entrar em sintaxe.

1. Cap. 1: o que o MongoDB faz bem
2. Cap. 13: recursos que mudam o produto
3. Cap. 26: o que adiar
4. Cap. 27: custo de reversibilidade
5. Cap. 31: custo como parte da arquitetura

Os capítulos desta trilha não exigem laboratório.
