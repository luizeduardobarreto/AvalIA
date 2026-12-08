# Escopo clínico do AvalIA

Manter como núcleo: login e vínculo à clínica, contas individuais, equipe e acessos, cadastro e busca de pacientes, prontuário, histórico, consultas e rascunhos, exames e anexos, avaliações e cálculos, histórico e recuperação de relatórios, editor, prévia, impressão, assinatura e aparência. A página Início usa avaliações, registros clínicos e lembretes; o calendário de lembretes independe da agenda comercial.

## Inventário de retirada

| Grupo | Pode sair da experiência do produto | Dependência a conferir antes de apagar código ou dados |
| --- | --- | --- |
| Site e marketing | Site público, editor do site, fotos de capa e equipe para o site, páginas de serviços, captação, SEO e agendamento público | Imagens usadas em documentos e arquivos já referenciados são outra coisa. Preservar logotipo do relatório, timbrado, assinatura e marca d’água. |
| Recepção | Fila de chegada, chamada, TV/placar da sala, código da TV, Escuta inicial, classificação de risco, pré-triagem e tarefas de recepção | A implementação da fila abriga também exames, anexos e administração de acessos. Extrair esses fluxos antes de retirar o roteador compartilhado. |
| Agenda comercial | Agenda de marcação e encaixes, salas, horários, duração, serviços, confirmação e reagendamento públicos | Histórico e registros clínicos existentes podem referenciar agendamentos. Preservar as referências históricas e o calendário de lembretes. A configuração inicial também pode usar partes do cadastro de serviços. |
| CRM comercial | Funil e etapas de captação, quadro, valor estimado, recuperação e radar de pacientes inativos | Cadastro e lista de pacientes ainda usam convenções de etapa de forma interna. Separar esses campos antes de retirar esquema ou filtros. A remoção do CRM não inclui histórico clínico. |
| Cobrança | Painel financeiro, indicadores comerciais, caixa, despesas, repasses/comissões, convênios de faturamento, Pix, sinais e pagamentos | Algumas rotas administrativas e dados de consultas são compartilhados. Remover recursos de cobrança sem apagar metadados de documentos existentes. |
| Venda de serviços | Propostas, orçamentos, contratos, pacotes, parcelamento e aceite público | Diferenciar proposta comercial de conduta ou plano clínico registrado no prontuário. |
| Comunicação e automação | Conexão WhatsApp, conversas, mensagens automáticas, notificações comerciais, IA de atendimento e recuperação, webhooks comerciais, chaves e API pública para integrações | Conferir as chamadas do serviço de atendimento e configuração inicial. A IA legada não é necessária para a pontuação dos testes do AvalIA. |
| Gestão e distribuição do sistema original | Painel de agência, indicadores multisserviço, telas de conexões, pedágio e navegação de demonstração comercial | Manter o vínculo de usuários à clínica e a separação de dados entre clínicas. A criação da conta principal é parte do núcleo. |
| SUS | Radar de alterações, credenciamento, painel de produção, consulta SIGTAP e validação de faturamento | Antes de retirar toda a base DATASUS, verificar quais componentes ainda consultam os dados de CID e manter a busca clínica quando necessária. |
| Recursos clínicos opcionais | Mapa corporal, prescrições e documentos específicos além de relatórios de avaliação | Só retirar da interface após decidir como exibir conteúdo histórico. Não remover campos e registros já gravados. Exames e anexos continuam no núcleo. |

A lista organiza recursos para desativação ou retirada em etapas. Os módulos compartilhados e os dados históricos exigem refatoração e conferência antes de uma remoção definitiva.
