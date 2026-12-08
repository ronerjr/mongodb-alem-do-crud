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

- 📄 **Versão em PDF:** em breve, na pasta `docs/`
- 🧪 **Laboratórios:** pasta `labs/`, cada um com `README.md`, `docker-compose.yml` e scripts `mongosh`

---

## ⚠️ Sobre os exemplos

Os exemplos foram escritos para **MongoDB 7.0 ou superior**. Recursos como transações multi-documento, change streams e índices de busca dependem de replica set ou de Atlas, e variam conforme a versão e o provedor. O Capítulo 30 trata desse ponto em detalhe.

Os laboratórios usam Docker. O lab-01 roda um servidor simples, sem replica set; os laboratórios que dependem de transações e change streams usarão replica set de um nó. Antes de levar qualquer trecho para produção, valide com a versão exata que você roda.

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

---

## 🧪 Laboratórios

| Lab | Tema | Capítulos relacionados |
|-----|------|------------------------|
| [lab-01](labs/lab-01-indices-e-explain) | Índices e `explain` com 1 milhão de documentos | 6, 7 |

Os demais laboratórios (embed vs. reference, transações, backup e restore, change streams, migração de schema e sharding) serão publicados nas próximas versões.

---

## 📋 Templates Práticos

- 🏛️ [ADR (Architecture Decision Record)](templates/adr-template.md)
- 📝 [RFC Técnico (Request for Comments)](templates/rfc-template.md)
- 🔄 [Checklist de Migração de Schema/Dados em Produção](templates/checklist-migration.md)
- ⚙️ [Checklist de Infraestrutura e Operação de Banco de Dados](templates/checklist-infra.md)

---

## ⚖️ Licença

Distribuído sob a licença [CC BY-NC-SA 4.0](LICENSE) (Creative Commons Atribuição-NãoComercial-CompartilhaIgual 4.0 Internacional).

---

## 👤 Autor

**Roner Damaso Junior** — Staff-level Software Engineer & Technical Architect.

- 🌐 GitHub: [@ronerjr](https://github.com/ronerjr)
- 💼 LinkedIn: [linkedin.com/in/ronerjr](https://linkedin.com/in/ronerjr)
