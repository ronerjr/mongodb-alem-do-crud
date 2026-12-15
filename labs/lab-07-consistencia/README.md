# Lab 07 — writeConcern, readConcern e troca de primário

**Capítulos relacionados:** 12 (Operação contínua), 20 (Transação síncrona vs. assíncrona) e 21 (Consistência forte vs. eventual).

## Objetivo

Medir o custo e o efeito de três escolhas de consistência: o nível de confirmação de escrita, o nível de leitura em secundário e o que acontece quando o primário troca.

## Como executar

```bash
labs/_infra/run.sh labs/lab-07-consistencia/scripts/consistencia.js
```

## Resultado medido

Medido com MongoDB 9.0.8. A data exata da execução não ficou registrada; último commit deste arquivo: `459420f` (2026-12-08).

| Medição | Resultado |
|---------|-----------|
| Escrita com `w:1` | 1,34 ms por escrita |
| Escrita com `w:majority` | 1,88 ms por escrita |
| Leitura em secundário após escrita `w:1` com `readConcern: local` | 8 de 200 não encontrados |
| Leitura em secundário após escrita `w:majority` com `readConcern: majority` | 0 de 200 não encontrados |
| Troca de primário (`replSetStepDown` de 10 s) | primário mudou de mongo1 para mongo2 |
| Primeira escrita bem-sucedida após a renúncia | 10,8 s |

## O que observar

- `w:majority` custa um pouco mais de latência. Neste cluster local, a diferença é de cerca de meio milissegundo por escrita.
- Ler de um secundário logo após escrever pode não encontrar o documento quando a escrita foi confirmada só pelo primário.
- Na troca de primário, as escritas esperam até a nova eleição. O tempo medido inclui os 10 segundos da renúncia e as tentativas do driver (`retryWrites` ativo por padrão).

## Limitações

- O lab não simula partição de rede nem perda de escrita. Para isso, seria preciso isolar um nó, o que foge do escopo de um cluster de desenvolvimento.
- Os números dependem da carga e do hardware.

## Limpeza

```bash
labs/_infra/run.sh labs/lab-07-consistencia/scripts/limpar.js
```
