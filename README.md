# PsicoLírico — guia do projeto

Um catálogo de artistas, álbuns, singles e letras. O site tem visual escuro próprio, páginas de perfil para cada artista e não hospeda arquivos de áudio.

## Arquivos

- `index.html`: estrutura do site, páginas de artistas e formulários.
- `style.css`: identidade visual e adaptação para celulares.
- `script.js`: catálogo, busca, perfis, letras, login e cadastro de conteúdo.
- `config.js`: URL e chave pública do projeto Supabase.
- `schema.sql`: tabelas e permissões do banco (arquivo SQL na raiz do repositório).
- `assets/`: capas e imagens públicas do site.

## Banco e permissões

O projeto Supabase já foi criado e o arquivo `schema.sql` já foi executado. O catálogo é público para leitura. Para editar, o e-mail precisa estar cadastrado na tabela `editor_users`; as regras do banco bloqueiam alterações de quem não está autorizado. A exclusão de artistas fica reservada à conta de Eduardo.

## Como entrar pela primeira vez

1. Abra o site publicado: <https://eduardorlp.github.io/psicolirico-site/?v=psicolirico-20261211-delete-owner>.
2. Clique em **Entrar** e depois em **Primeira vez? Criar conta**.
3. Use o e-mail aprovado e escolha uma senha de pelo menos 8 caracteres. Essa senha é criada no PsicoLírico; não é a senha do Google.
4. Abra a mensagem de confirmação enviada pelo Supabase e clique no link. Veja também a pasta de spam.
5. Volte ao site e entre usando o mesmo e-mail e a senha criada no passo 3.

Se já criou uma conta e não lembra a senha, use **Esqueci minha senha** na tela de login, informe seu e-mail e siga o link enviado. Se o cadastro ainda não foi confirmado, procure o e-mail de confirmação antes de tentar entrar.

## Redirecionamentos de autenticação

No painel Supabase, em **Authentication → URL Configuration**, configure o endereço do site como Site URL e adicione este endereço à lista de Redirect URLs:

`https://eduardorlp.github.io/psicolirico-site/`

Isso permite que os links de confirmação e recuperação voltem ao site publicado.

## Editar o catálogo

Depois de entrar com um e-mail aprovado, aparece o botão **Gerenciar**. Use os formulários para cadastrar ou editar artistas, fotos de perfil, lançamentos, capas, músicas e letras. Adicione os e-mails dos amigos à tabela `editor_users` para liberar a edição para eles.

## Publicação

O repositório público é <https://github.com/EduardoRlp/psicolirico-site>. O GitHub Pages publica os arquivos da branch `main`, na pasta raiz do repositório. A chave `publishable` do Supabase pode aparecer no código; nunca coloque chaves `secret` ou `service_role` no site ou no GitHub.
