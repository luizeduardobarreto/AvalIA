# Persistência do preview AvalIA

O SQLite, os uploads e a chave local usam a pasta de dados do AvalIA. Na imagem Docker, o caminho padrão é `/app/data`. A variável `AVALIA_DATA_DIR` permite mudar o diretório inteiro. Configurações individuais existentes, como `PULSO_DB_PATH`, têm precedência.

## Render

1. Verifique se o ambiente atual contém dados que precisam ser preservados. Exporte uma cópia antes de trocar a instância ou montar o disco. Um disco novo começa vazio.
2. No serviço Docker do preview, use uma instância que aceite disco persistente e monte-o em `/app/data`. Se optar por outro caminho, configure `AVALIA_DATA_DIR` para apontar para ele.
3. Confira se as variáveis individuais de armazenamento, quando definidas, apontam para dentro do volume. Preserve a chave existente, seja no arquivo `.pulso-secret.key` ou em `PULSO_SECRET_KEY`.
4. Com dados fictícios, crie uma avaliação, envie um formulário e confirme a leitura depois de um restart e de um deploy.

## Cópia e restauração

Execute `node scripts/backup-avalia.mjs /caminho/novo/backup` no ambiente com acesso aos dados. Faça a cópia em um período sem gravação de anexos ou mídia, para que os arquivos correspondam ao banco. O SQLite usa sua API de backup e a cópia passa por uma verificação de integridade. Guarde a cópia em armazenamento privado. Se a chave estiver em variável de ambiente, guarde-a separadamente.

Para testar a restauração, copie o conteúdo do backup para um diretório vazio, execute o AvalIA isoladamente com `AVALIA_DATA_DIR` apontando para esse diretório e use a mesma chave de origem. Confirme que a conta, uma avaliação e um anexo fictício podem ser abertos. Preserve o backup original até conferir o ambiente restaurado.
