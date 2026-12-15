# Lab 10 — Multi-tenancy: filtro na aplicação e banco por tenant

**Capítulos relacionados:** 24 (Multi-tenancy: filtro na aplicação vs. banco por tenant) e 15 (Banco compartilhado vs. banco por serviço).

## Objetivo

Mostrar o risco de vazamento em uma coleção compartilhada sem filtro obrigatório, o efeito de um repositório que impõe o tenant, e o custo de criar um banco por tenant.

## Como executar

```bash
labs/_infra/run.sh labs/lab-10-multi-tenancy/scripts/tenancy.js
```

Por padrão, o script cria 40 bancos de tenant de exemplo e os remove ao final. Para outro número, passe `N_BANCOS`:

```bash
N_BANCOS=100 labs/_infra/run.sh labs/lab-10-multi-tenancy/scripts/tenancy.js
```

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `8be3b25` (2026-12-08).

| Medição | Resultado |
|---------|-----------|
| Consulta sem filtro de tenant | 3.000 pedidos de 30 lojas diferentes |
| Repositório para `loja-7` | 100 pedidos, 1 loja |
| Repositório sem tenant | recusa a consulta |
| 40 bancos de tenant, criados com índice | 961 ms |

## O que observar

- A consulta sem filtro devolve dados de todas as lojas. Nenhum erro aparece, e o código parece correto se a equipe não testar com dois tenants.
- O repositório torna o filtro obrigatório, mas só funciona se todo acesso passar por ele. Uma consulta direta à coleção contorna a regra.
- Banco por tenant isola dados por construção, mas o custo cresce com o número de bancos. Em um teste anterior, 279 bancos deixaram o cluster sem resposta durante a remoção (veja o README da infraestrutura).

## Tradeoff

| Coleção compartilhada | Banco por tenant |
|-----------------------|------------------|
| Custo baixo por tenant | Custo maior por tenant |
| Isolamento depende de código | Isolamento lógico forte |
| Backup e remoção por tenant são complexos | Backup e remoção por banco |

## Limpeza

O próprio script remove os bancos `tenant_*` ao final. Se ele for interrompido, rode o limpador, que remove apenas os bancos `tenant_*` deste laboratório:

```bash
labs/_infra/run.sh labs/lab-10-multi-tenancy/scripts/limpar.js
```
