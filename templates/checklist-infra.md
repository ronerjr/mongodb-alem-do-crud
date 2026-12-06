# Checklist de Infraestrutura e Operação de Banco de Dados

Use este checklist ao provisionar um novo cluster, ao revisar um existente ou antes de uma mudança de topologia. Itens marcados como "evidência" pedem um valor ou um link, não apenas uma confirmação.

**Ambiente:** ______________________
**Versão do MongoDB:** ______________________
**Provedor/topologia (Atlas, self-managed, outro):** ______________________
**Responsável:** ______________________
**Data da última revisão:** ______________________

---

## 1. Topologia e alta disponibilidade

- [ ] Replica set com número ímpar de membros votantes (ou arbiter justificado)
- [ ] Membros distribuídos em zonas de disponibilidade diferentes
- [ ] Write concern e read concern definidos explicitamente para as cargas críticas
- [ ] Procedimento de failover testado nos últimos 6 meses (evidência: data do teste)
- [ ] Sharding avaliado: chave de fragmentação documentada, ou justificativa para não usar

## 2. Capacidade e recursos

- [ ] Working set cabe na memória com folga (evidência: tamanho do working set e RAM)
- [ ] Armazenamento com IOPS e throughput compatíveis com o pico medido
- [ ] Limite de conexões dimensionado (`maxIncomingConnections`) e pool da aplicação configurado
- [ ] Crescimento previsto para 6 e 12 meses (evidência: volume atual e taxa de crescimento)
- [ ] Alertas de uso de disco, memória e CPU configurados com limiares definidos

## 3. Segurança

- [ ] Autenticação habilitada; nenhum acesso anônimo
- [ ] Autorização com papéis mínimos por aplicação e por pessoa
- [ ] TLS habilitado para conexões de cliente e entre membros
- [ ] Rede restrita: apenas origens conhecidas (sem `0.0.0.0/0` em produção)
- [ ] Segredos armazenados em cofre, não em código ou arquivos de configuração versionados
- [ ] Auditoria de acesso administrativo ativa, onde disponível

## 4. Backup e recuperação

- [ ] Backup contínuo ou agendado, com retenção definida (evidência: política de retenção)
- [ ] Ponto de recuperação (RPO) e tempo de recuperação (RTO) definidos e aceitos pelo negócio
- [ ] Restauração testada em ambiente isolado nos últimos 3 meses (evidência: data e tempo medido)
- [ ] Backup armazenado fora do cluster principal e fora da região principal

## 5. Índices e desempenho

- [ ] Índices revisados contra os padrões de acesso reais
- [ ] Índices não usados identificados e removidos ou ocultados (`hideIndex`)
- [ ] Profiler ou monitoramento de consultas lentas ativo, com limiar definido
- [ ] Consultas críticas verificadas com `explain("executionStats")`

## 6. Observabilidade

- [ ] Métricas de latência, operações, replicação e erros coletadas
- [ ] Dashboard único para o time de plantão
- [ ] Alertas com dono e runbook associado
- [ ] Logs centralizados e com retenção definida

## 7. Mudanças e manutenção

- [ ] Mudanças de topologia ou versão passam por ADR ou RFC
- [ ] Janela de manutenção definida e comunicada
- [ ] Atualizações de versão planejadas com teste em ambiente de homologação
- [ ] Ambientes de teste e desenvolvimento usam dados anonimizados ou sintéticos

## 8. Custo

- [ ] Custo mensal atribuído ao produto ou time responsável (evidência: valor e origem)
- [ ] Recursos ociosos identificados (clusters, réplicas, armazenamento)
- [ ] Revisão de custo agendada com periodicidade definida
