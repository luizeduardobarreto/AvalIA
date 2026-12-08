# AvalIA — primeira etapa clínica

A interface passa a abrir em Pacientes. As únicas seções navegáveis são Pacientes, Consultas, Equipe e acessos e Meu perfil. As antigas rotas de marketing, TV, gestão financeira e Radar SUS passam a abrir a base de pacientes. Os serviços e tabelas legados permanecem no servidor por compatibilidade; esta etapa não é uma remoção destrutiva de dados.

## Fluxo disponível

- Cadastrar paciente, buscar por nome, CPF ou contato e abrir ficha em página ampla.
- Consultar resumo, cadastro, histórico, exames e anexos.
- Abrir consulta com quatro editores: anamnese/antecedentes, observações, avaliação/hipóteses e conduta.
- Formatação em negrito, itálico, listas e desfazer/refazer.
- Rascunho automático no SQLite, separado por clínica, paciente e usuário, recuperável ao reabrir.
- Revisão do rascunho impede sobrescrever alterações concorrentes de outra aba.
- Registrar no prontuário preserva texto simples para documentos legados e HTML sanitizado para a leitura formatada. Um identificador impede duplicidade por repetição da mesma requisição.

## Executar

Node.js 22.13 ou superior. Instale com `npm ci`.

- Desenvolvimento: `npm run dev` inicia API e Vite; use a URL impressa pelo Vite.
- Versão compilada: `npm run build` e `npm start`; painel em `http://127.0.0.1:4320/admin`.
- Demonstração local: `/admin?demo`.
- Verificações: `npm run typecheck`, `npm run build`, `npm run test:clinical`.

A primeira inicialização cria a tabela `consultation_drafts` e adiciona `rich_content_json` e `consultation_key` às evoluções existentes. Faça cópia da pasta `data/` antes de atualizar uma instalação que contenha dados importantes. Não copie o banco ou credenciais para o Git.

## Verificado nesta etapa

Teste HTTP com SQLite temporário: cadastro, recuperação de rascunho, HTML sanitizado, conflito entre abas, acesso autenticado, bloqueio da recepção, isolamento entre clínicas e usuários, limite de conteúdo, registro definitivo e repetição sem duplicidade.

No navegador: lista de pacientes, abertura de atendimento, edição, salvamento, recuperação após recarga e inclusão no histórico.

## Próximas etapas

Processos de avaliação com várias sessões, instrumentos, pontuação, responsáveis e relatórios consolidados ainda serão implementados. A agenda original foi retirada da navegação junto com sua sala de espera e caixa; a agenda clínica simplificada pode ser acrescentada posteriormente. Os documentos legados usam a versão de texto simples da consulta. Um rascunho por profissional/paciente é suportado nesta etapa.
