# PsicoLírico — guia do projeto

Um catálogo de artistas, álbuns, singles e letras. O site tem visual escuro próprio, páginas de perfil e feed para cada artista e não hospeda arquivos de áudio.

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

1. Abra o site publicado: <https://eduardorlp.github.io/psicolirico-site/?v=psicolirico-20261211-recent-feed>.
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

Depois de entrar com um e-mail aprovado, aparecem **Postar letra** e **Artistas**. Use **Artistas** para criar ou editar perfis e fotos. Para publicar, escolha **Postar letra**, selecione o artista e então crie um single, crie uma faixa em um álbum novo ou adicione a letra a um lançamento que já existe. A página inicial tem uma seção de **Lançamentos recentes**, ordenada pela data de lançamento ou, quando ela não foi informada, pela data em que o lançamento entrou no catálogo. No perfil de cada artista há um feed para publicar novidades e bastidores. Cada conta pode ser vinculada a um artista; os posts ficam nesse perfil, e as regras do banco deixam cada pessoa editar ou excluir somente as próprias publicações. Para publicar letras, artistas e feed, a conta também precisa estar em `editor_users`.

## Ativar o feed no Supabase

O feed precisa de tabelas e regras novas no banco. Depois que a versão do site for publicada, abra o arquivo `schema.sql` na raiz deste repositório, copie o conteúdo completo e execute no **SQL Editor** do mesmo projeto Supabase. Esse arquivo também contém as regras já usadas pelo site e pode ser executado novamente para criar o feed.

Para vincular um colaborador a um artista, a pessoa precisa primeiro criar e confirmar a conta no site. No SQL Editor, substitua os dois exemplos e execute:

```sql
insert into public.editor_users (email)
values (lower('EMAIL_DO_COLABORADOR'))
on conflict (email) do nothing;

insert into public.artist_accounts (user_id, artist_id)
select conta.id, artista.id
from auth.users as conta
cross join public.artist_profiles as artista
where lower(conta.email) = lower('EMAIL_DO_COLABORADOR')
  and artista.name = 'NOME DO ARTISTA'
on conflict (user_id) do update set artist_id = excluded.artist_id;
```

É permitido vincular mais de uma conta ao mesmo artista; cada conta fica ligada a apenas um perfil. A conta de Eduardo é vinculada automaticamente ao perfil Roleplay quando o `schema.sql` é executado. No perfil do artista, o feed reúne letras publicadas e anúncios; cada conta pode editar ou excluir apenas seus próprios anúncios.

## Publicação

O repositório público é <https://github.com/EduardoRlp/psicolirico-site>. O GitHub Pages publica os arquivos da branch `main`, na pasta raiz do repositório. A chave `publishable` do Supabase pode aparecer no código; nunca coloque chaves `secret` ou `service_role` no site ou no GitHub.
