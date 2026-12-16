# Apêndice A — Certificações e trilhas de evolução

Este apêndice sugere caminhos de estudo para aprofundar os temas do guia. Certificações e cursos mudam com frequência. Confira sempre o catálogo atual do fornecedor antes de planejar um investimento de tempo ou dinheiro.

## Trilhas de estudo oficiais

A MongoDB University oferece cursos gratuitos e certificações em formato de prova, com trilhas voltadas a desenvolvedores e a administradores de banco. Procure o catálogo atual pelo nome do provedor. Os temas mais relevantes para este guia são:

- Modelagem de dados e padrões de schema
- Índices, consultas e análise de desempenho
- Agregação e pipelines
- Administração, segurança e backup
- Operação em ambiente gerenciado

## Trilhas por tema do guia

| Tema | Capítulos relacionados | Estudo sugerido |
|------|------------------------|-----------------|
| Modelagem e schema | 1, 2, 16, 28 | Documentação oficial de modelagem e de validação de schema |
| Índices e performance | 6, 7 | Documentação de índices, `explain` e profiler |
| Cache e busca | 3, 4, 17, 23 | Documentação de TTL, Atlas Search e busca vetorial |
| Transações e consistência | 9, 20, 21 | Documentação de transações, `readConcern` e `writeConcern` |
| Segurança | 10, 24 | Documentação de autenticação, papéis e criptografia |
| Backup e recuperação | 11 | Documentação de backup, restauração e oplog |
| Operação | 12, 33 | Documentação de métricas, `serverStatus` e planejamento de capacidade |
| Arquitetura | 14, 15, 19, 22, 26 | Livros e artigos sobre sistemas distribuídos e padrões de integração |
| Governança e custo | 27, 31, 32, 34 | Práticas de FinOps e registro de decisões de arquitetura |

## Sugestões de evolução

1. **Pratique com os laboratórios.** Refaça o lab-01 com a versão que você usa em produção, e meça a diferença.
2. **Leia a documentação da versão exata.** Os exemplos deste guia foram revisados para MongoDB 9.0 (linha atual), e os laboratórios rodam na 9.0.8. Recursos e nomes mudam entre versões.
3. **Escreva um ADR real.** Aplique o template em uma decisão do seu time. O exercício vale mais que qualquer certificado.
4. **Participe de revisões de schema.** Leia propostas de outros times e pergunte pelo padrão de acesso.
5. **Acompanhe o ambiente gerenciado.** Confira as notas de versão do provedor que você usa, principalmente sobre recursos de busca e de análise.
