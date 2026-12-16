# Lab 08 — Backup consistente, restauração e conferência

**Capítulos relacionados:** 11 (Backup que nunca foi restaurado) e 30 (Ambiente gerenciado).

## Objetivo

Executar o fluxo completo: criar um dump consistente com oplog, simular a restauração e restaurar em um ambiente separado, conferindo o resultado.

## Como executar

```bash
labs/lab-08-backup-restauracao/backup.sh
```

O script usa as ferramentas `mongodump` e `mongorestore` que vêm na imagem do MongoDB 9.0.8. O arquivo de backup fica em `labs/lab-08-backup-restauracao/out/` (fora do versionamento).

## Resultado medido

Medido com MongoDB 9.0.8 em 2026-12-16, no commit `bb46121`.

- Dados de origem: 50.000 pedidos e um índice composto.
- Dump com `--oplog` e compressão: 17 MB em 2 a 4 segundos, conforme a medição desta rodada. O dump cobre todos os bancos do cluster, porque `--oplog` não aceita filtro por banco.
- Simulação com `--dryRun`: executou sem importar dados.
- Restauração para `aurora_restore`: 50.000 documentos e índice recriado; nesta rodada, o tempo da restauração não foi medido separadamente.
- Conferência: contagens iguais, `CONFERE`.

## O que observar

- Sem `--oplog`, um dump feito durante escritas pode não representar um único instante. Com ele, o resultado é consistente com o momento do oplog.
- `--oplog` é exclusivo de replica set e não combina com `--db`, `--collection` ou `--query`. Por isso o dump é do cluster inteiro.
- A restauração foi feita em um banco de destino (`--nsTo`), para não tocar na origem. Em um incidente real, esse passo é o que precisa de ensaio com cronômetro.
- A simulação com `--dryRun` mostra erros de configuração, mas não confirma que os dados estão íntegros. Só a conferência após a restauração faz isso.

## Limitações

- Volume pequeno. O tempo de restauração cresce com o volume; meça com dados do seu tamanho.
- O lab não testa backup contínuo com ponto no tempo, que é um recurso do serviço gerenciado.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-08-backup-restauracao/scripts/limpar.js
rm -rf labs/lab-08-backup-restauracao/out
```
