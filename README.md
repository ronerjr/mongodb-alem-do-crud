# MongoDB Além do CRUD

> Um guia de decisão de arquitetura para quem usa MongoDB em produção — não é sobre sintaxe, é sobre trade-offs.

<p align="left">
  <img src="https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/License-CC_BY--NC--SA_4.0-lightgrey.svg?style=for-the-badge" alt="CC BY-NC-SA 4.0" />
  <a href="https://linkedin.com/in/ronerjr"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>
</p>

`#mongodb` `#database-architecture` `#system-design` `#software-architecture` `#technical-guide`

---

## 🎯 Sobre o Guia

Este material discute decisões de arquitetura que aparecem quando um sistema usa MongoDB de verdade: modelagem orientada a documentos, embed versus reference, índices, transações, consistência, sharding, backup, migrações sem downtime e custo.

O guia é organizado em torno de **escolhas**, não de comandos. Cada capítulo mostra o erro comum, critérios objetivos de uso, o que se ganha e o que se perde, e um exemplo mínimo e seguro para produção. Os laboratórios em `labs/` transformam os conceitos em experimentos reproduzíveis.

Para acompanhar o raciocínio de um produto do zero até a escala, o guia usa um estudo de caso contínuo: a **Aurora Marketplace**, um SaaS B2B multi-tenant.

- 📄 **Versão em PDF:** [docs/MongoDB_Alem_do_CRUD.pdf](docs/MongoDB_Alem_do_CRUD.pdf), gerada por `python3 tools/gerar_pdf.py`
- 🤖 **Para assistentes de IA:** o livro inteiro em Markdown em [docs/MongoDB_Alem_do_CRUD.md](docs/MongoDB_Alem_do_CRUD.md), um índice com resumo por capítulo em [llms.txt](llms.txt) e instruções prontas para colar em [ia/instrucoes-assistente.md](ia/instrucoes-assistente.md). Os dois primeiros são gerados por `python3 tools/gerar_ia.py`.
- 🧪 **Laboratórios:** pasta `labs/`, rodando em Docker com MongoDB 9.0.8 (linha 9.0, a atual). A maioria usa o mesmo replica set de três nós; o lab 12 sobe um cluster sharded próprio. Veja [labs/_infra](labs/_infra/README.md).

---

## ⚠️ Sobre os exemplos

Os exemplos foram revisados para **MongoDB 9.0**, a linha atual, e os laboratórios foram executados na versão **9.0.8**. Quando um recurso exige versão mínima, o capítulo indica. Transações multi-documento e change streams exigem replica set, e a busca vetorial e a busca textual avançada dependem do Atlas. Esses pontos variam conforme a versão e o provedor. O Capítulo 30 trata disso em detalhe.

Os laboratórios usam Docker. A maioria roda em replica set de três nós, porque transações, change streams e troca de primário exigem isso. O lab 12 sobe um cluster sharded próprio. Antes de levar qualquer trecho para produção, valide com a versão exata que você roda.

---

## 🧭 Por onde começar

Escolha a pergunta que você tem agora:

- **"Vou escolher entre SQL e MongoDB?"** Leia o [Capítulo 0](complementos/antes-relacional-ou-documento.md), depois o capítulo 1 e o capítulo 5.
- **"A consulta está lenta."** Capítulos 6 e 7, e o [lab-01](labs/lab-01-indices-e-explain). Antes de mudar qualquer coisa, meça.
- **"Preciso de Redis?"** Capítulo 3, com o [lab-03](labs/lab-03-ttl-cache) e o [lab-13](labs/lab-13-cache-redis).
- **"Como modelo meu documento: embed ou reference?"** Capítulo 2 e o capítulo 16, com a matriz de decisão.
- **"Vou para produção e preciso de um guia de decisões."** A [matriz de decisão rápida](complementos/apendice-d-matriz-de-decisao.md) e o [mapa de leitura por perfil](complementos/mapa-de-leitura.md).

---

## 📚 Sumário do Guia

### Parte 1 — Pensar MongoDB além dos documentos
- **1.** MongoDB não é apenas um banco de documentos
- **2.** O modelo de documento é uma decisão de produto

### Parte 2 — Menos infraestrutura, mais inteligência
- **3.** Antes de adicionar Redis, veja se você realmente precisa dele
- **4.** Busca inteligente sem Elasticsearch
- **5.** Documentos, vetores e relacional — mas não tudo ao mesmo tempo

### Parte 3 — Performance que não nasce de achismo
- **6.** O índice certo acelera; o errado cobra juros
- **7.** Pare de adivinhar: use `explain("executionStats")`
- **8.** Dados grandes não exigem banco novo, exigem estratégia

### Parte 4 — Confiabilidade e segurança desde o início
- **9.** Transações e concorrência: o problema invisível até quebrar produção
- **10.** Segurança não é apenas colocar senha no banco
- **11.** Backup que nunca foi restaurado não é backup
- **12.** Operação contínua: cache, conexões e profiler

### Parte 5 — MongoDB preparado para o futuro
- **13.** Recursos que desbloqueiam novos produtos

### Parte 6 — O mapa de decisões de arquitetura
- **14.** Monólito modular vs. microsserviços
- **15.** Banco compartilhado vs. banco por serviço
- **16.** Embed vs. reference — matriz de decisão
- **17.** Cache local vs. TTL collection vs. Redis
- **18.** View vs. materialized view vs. coleção de leitura
- **19.** Change streams vs. lógica na aplicação vs. fila assíncrona
- **20.** Transação síncrona vs. processamento assíncrono
- **21.** Consistência forte vs. consistência eventual
- **22.** Sharding vs. arquivamento vs. banco analítico
- **23.** Atlas Search vs. Elasticsearch/OpenSearch
- **24.** Multi-tenancy: filtro na aplicação vs. banco por tenant
- **25.** ObjectId vs. UUID vs. IDs numéricos
- **26.** Não faça ainda — o checklist do que evitar cedo demais

### Parte 7 — Decisões que sobrevivem à produção e ao time
- **27.** Custo de reversibilidade
- **28.** Evolução de schema sem downtime
- **29.** De sinal qualitativo a métrica
- **30.** O que muda em ambiente gerenciado
- **31.** Custo é arquitetura: FinOps para decisões de banco
- **32.** Governança, ownership e ADRs
- **33.** Ambientes efêmeros e capacity planning
- **34.** Da decisão à RFC

### Complementos
- [Checklist final — antes de mudar a arquitetura](complementos/checklist-final.md)
- [Apêndice A — Certificações e trilhas de evolução](complementos/apendice-a-certificacoes-e-trilhas.md)
- [Apêndice B — Referências rápidas (operadores, comandos `mongosh`, tipos de índice)](complementos/apendice-b-referencias-rapidas.md)
- [Apêndice C — Templates prontos](complementos/apendice-c-templates.md)
- [Referências bibliográficas, por capítulo](complementos/referencias.md)
- [Glossário](complementos/glossario.md)
- [Índice remissivo](complementos/indice-remissivo.md)
- [Capítulo 0 — Relacional ou documento: como decidir](complementos/antes-relacional-ou-documento.md)
- [Mapa de leitura por perfil](complementos/mapa-de-leitura.md)
- [Apêndice D — Matriz de decisão rápida](complementos/apendice-d-matriz-de-decisao.md)

---

## 🧪 Laboratórios

Quase todos os laboratórios usam o cluster de [labs/_infra](labs/_infra/README.md); o lab 12 tem o seu próprio, e os labs 13 e 14 somam Redis e RabbitMQ. Cada um tem um objetivo, um roteiro, resultados medidos e perguntas para discutir.

| Lab | Tema | Capítulos relacionados |
|-----|------|------------------------|
| [lab-01](labs/lab-01-indices-e-explain) | Índices e `explain` com 1 milhão de documentos | 6, 7 |
| [lab-02](labs/lab-02-embed-vs-reference) | Embed vs. reference, crescimento de array e limite de 16 MiB | 2, 16 |
| [lab-03](labs/lab-03-ttl-cache) | TTL collection: remoção não imediata e filtro de validade | 3, 17 |
| [lab-04](labs/lab-04-busca) | Regex, índice de texto e erro de digitação | 4, 23 |
| [lab-05](labs/lab-05-concorrencia) | Atualização perdida, `$inc`, versão e transação | 9, 21 |
| [lab-06](labs/lab-06-change-streams) | Change streams com retomada após queda | 13, 19 |
| [lab-07](labs/lab-07-consistencia) | writeConcern, readConcern e troca de primário | 12, 20, 21 |
| [lab-08](labs/lab-08-backup-restauracao) | Backup com oplog, restauração e conferência | 11, 30 |
| [lab-09](labs/lab-09-evolucao-schema) | Evolução de schema em lotes, retomável | 27, 28 |
| [lab-10](labs/lab-10-multi-tenancy) | Vazamento entre tenants e banco por tenant | 15, 24 |
| [lab-11](labs/lab-11-outbox-idempotencia) | Outbox e consumidor idempotente | 19, 20 |
| [lab-12](labs/lab-12-sharding-chave) | Chave de shard: distribuição de escrita e roteamento de consulta | 22 |
| [lab-13](labs/lab-13-cache-redis) | Cache local, TTL no MongoDB e Redis: latência, throughput e expiração | 3, 17 |
| [lab-14](labs/lab-14-outbox-broker) | Outbox com RabbitMQ: reentrega, consumidor idempotente e conferência | 19, 20 |
| [lab-15](labs/lab-15-percentil-latencia) | Média esconde a cauda: percentil de latência de um painel | 29 |
| [lab-16](labs/lab-16-views-leitura) | View, view materializada e coleção de leitura: latência, escrita e defasagem | 18 |

**Fora do alcance local:** Atlas Search e busca vetorial (capítulos 4, 5 e 23), Queryable Encryption e Online Archive (capítulos 8, 10 e 30). O lab 12 cobre sharding com um cluster próprio, mas sem a operação de um cluster grande. Esses recursos dependem do Atlas ou de componentes que não rodam em um `mongod` de desenvolvimento. Os capítulos explicam o tradeoff, mas os laboratórios não o reproduzem.

---

## 🔎 Verificação

Antes de commitar mudanças nos capítulos, nos complementos ou nos labs, rode:

```bash
python3 tools/verificar.py
```

O script confere os links, a sintaxe dos blocos JavaScript e dos scripts dos labs, os arquivos do Docker Compose, e se o livro em Markdown, o PDF e o `llms.txt` estão em dia com os capítulos. Com `--labs`, ele também sobe o cluster e roda o lab-01 como teste de fumaça.

Para executar os testes de verdade, com Docker em funcionamento:

```bash
python3 tools/testar_labs.py              # roda os comandos de cada lab, na ordem do README
python3 tools/testar_exemplos.py          # roda os blocos de código dos capítulos e complementos
```

O `testar_exemplos.py` sobe sozinho os clusters e as imagens que cada exemplo precisa. Os exemplos de busca usam a imagem `mongodb/mongodb-atlas-local:9.0.9`, que traz o serviço de busca do Atlas para rodar localmente. Os relatórios ficam em `labs-resultados/`, fora do Git.

---

## 📋 Templates Práticos

- 🏛️ [ADR (Architecture Decision Record)](templates/adr-template.md)
- 📝 [RFC Técnico (Request for Comments)](templates/rfc-template.md)
- 🔄 [Checklist de Migração de Schema/Dados em Produção](templates/checklist-migration.md)
- ⚙️ [Checklist de Infraestrutura e Operação de Banco de Dados](templates/checklist-infra.md)

---

## ⚖️ Licença

O **texto** do livro (capítulos, complementos, templates e este README) é distribuído sob a licença [CC BY-NC-SA 4.0](LICENSE) (Creative Commons Atribuição-NãoComercial-CompartilhaIgual 4.0 Internacional).

O **código** (scripts e configurações dos laboratórios em `labs/`, e as ferramentas em `tools/`) é distribuído sob a [licença MIT](LICENSE-CODE).

---

## 👤 Autor

**Roner Damaso Junior** — Staff-level Software Engineer & Technical Architect.

- 🌐 GitHub: [@ronerjr](https://github.com/ronerjr)
- 💼 LinkedIn: [linkedin.com/in/ronerjr](https://linkedin.com/in/ronerjr)
