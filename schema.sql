-- Estrutura do catálogo PsicoLírico.
-- Execute este arquivo no SQL Editor do seu projeto Supabase.

create extension if not exists pgcrypto;

create table if not exists public.editor_users (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

create table if not exists public.artist_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  genre text not null default '',
  bio text not null default '',
  avatar_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.releases (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artist_profiles(id) on delete cascade,
  title text not null,
  kind text not null check (kind in ('album', 'single')),
  cover_path text,
  release_year integer,
  release_date date,
  created_at timestamptz not null default now()
);

alter table public.releases
  add column if not exists release_date date;

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  release_id uuid not null references public.releases(id) on delete cascade,
  title text not null,
  lyrics text not null default '',
  credits text not null default '',
  details text not null default '',
  track_number integer not null default 1,
  created_at timestamptz not null default now()
);

alter table public.tracks
  add column if not exists credits text not null default '',
  add column if not exists details text not null default '';

create or replace function public.is_editor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.editor_users
    where lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );
$$;

grant usage on schema public to anon, authenticated;
grant execute on function public.is_editor() to anon, authenticated;

alter table public.editor_users enable row level security;
alter table public.artist_profiles enable row level security;
alter table public.releases enable row level security;
alter table public.tracks enable row level security;

drop policy if exists "editors can check their own access" on public.editor_users;
create policy "editors can check their own access"
  on public.editor_users for select to authenticated
  using (lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), '')));

drop policy if exists "anyone can read artists" on public.artist_profiles;
create policy "anyone can read artists"
  on public.artist_profiles for select to anon, authenticated using (true);
drop policy if exists "editors can add artists" on public.artist_profiles;
create policy "editors can add artists"
  on public.artist_profiles for insert to authenticated with check (public.is_editor());
drop policy if exists "editors can update artists" on public.artist_profiles;
create policy "editors can update artists"
  on public.artist_profiles for update to authenticated using (public.is_editor()) with check (public.is_editor());

create or replace function public.can_delete_artists()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_editor()
    and lower(coalesce((select auth.jwt() ->> 'email'), '')) = 'eduardo.barbulio25@gmail.com';
$$;
grant execute on function public.can_delete_artists() to authenticated;

create or replace function public.can_delete_lyrics()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_delete_artists();
$$;
revoke all on function public.can_delete_lyrics() from public, anon;
grant execute on function public.can_delete_lyrics() to authenticated;

create or replace function public.delete_lyric_track(target_track_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_release_id uuid;
  target_release_kind text;
begin
  if not coalesce(public.can_delete_lyrics(), false) then
    raise exception 'Somente a conta administradora pode excluir letras.';
  end if;

  select track.release_id, release.kind
    into target_release_id, target_release_kind
    from public.tracks as track
    join public.releases as release on release.id = track.release_id
    where track.id = target_track_id;

  if target_release_id is null then
    raise exception 'A letra não foi encontrada.';
  end if;

  delete from public.tracks where id = target_track_id;

  if target_release_kind = 'single'
     and not exists (select 1 from public.tracks where release_id = target_release_id) then
    delete from public.releases where id = target_release_id;
  end if;
end;
$$;
revoke all on function public.delete_lyric_track(uuid) from public, anon;
grant execute on function public.delete_lyric_track(uuid) to authenticated;

drop policy if exists "editors can delete artists" on public.artist_profiles;
drop policy if exists "only Eduardo can delete artists" on public.artist_profiles;
create policy "only Eduardo can delete artists"
  on public.artist_profiles for delete to authenticated using (public.can_delete_artists());

drop policy if exists "anyone can read releases" on public.releases;
create policy "anyone can read releases"
  on public.releases for select to anon, authenticated using (true);
drop policy if exists "editors can add releases" on public.releases;
create policy "editors can add releases"
  on public.releases for insert to authenticated with check (public.is_editor());
drop policy if exists "editors can update releases" on public.releases;
create policy "editors can update releases"
  on public.releases for update to authenticated using (public.is_editor()) with check (public.is_editor());

drop policy if exists "anyone can read tracks" on public.tracks;
create policy "anyone can read tracks"
  on public.tracks for select to anon, authenticated using (true);
drop policy if exists "editors can add tracks" on public.tracks;
create policy "editors can add tracks"
  on public.tracks for insert to authenticated with check (public.is_editor());
drop policy if exists "editors can update tracks" on public.tracks;
create policy "editors can update tracks"
  on public.tracks for update to authenticated using (public.is_editor()) with check (public.is_editor());

grant select on public.editor_users to authenticated;
grant select on public.artist_profiles, public.releases, public.tracks to anon, authenticated;
grant insert, update on public.artist_profiles, public.releases, public.tracks to authenticated;
grant delete on public.artist_profiles to authenticated;

-- Capas: leitura pública para exibição; somente colaboradores aprovados podem enviar ou alterar arquivos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "editors can upload covers" on storage.objects;
create policy "editors can upload covers"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and public.is_editor());
drop policy if exists "editors can update covers" on storage.objects;
create policy "editors can update covers"
  on storage.objects for update to authenticated
  using (bucket_id = 'covers' and public.is_editor())
  with check (bucket_id = 'covers' and public.is_editor());

-- Perfil e lançamento iniciais.
insert into public.artist_profiles (id, name, genre, bio)
values ('00000000-0000-0000-0000-000000000001', 'Roleplay', 'Rap independente', 'Artista independente com raízes no rap.')
on conflict (id) do nothing;

insert into public.releases (id, artist_id, title, kind, cover_path)
values ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Fique Meio Acordado', 'single', 'assets/fique-meio-acordado.png')
on conflict (id) do nothing;

insert into public.tracks (id, release_id, title, lyrics, track_number)
values (
  '00000000-0000-0000-0000-000000000003',
  '00000000-0000-0000-0000-000000000002',
  'Fique Meio Acordado',
  $lyrics$[Verse 1]
I remember when we were just two kids
I used to love you when I was six
Now I'm twenty and still want your lips
Hey!...
Do you remember?
We were in the same class
Damn...
You became awesome
I'm here I am...
Burning some grass
Haha...
Now skip it!

[Chorus]
Maybe it was just a dream
I kinda like you
Wasn't so bad how it seems
I kinda like you
Please, say you like me too

[Verse 2]
Now we were ten
Still innocent
Gimme a hug and I lost my mind
I get it when you sing a heart in my hand
But you didn't get my sign
Gave lights to start my band
I was solo
Didn't get it?
Covered with sand
Feeling dumb while kissing your photo
Haha...
Now skip it

[Chorus]
Maybe it was just a dream
I kinda like you
Wasn't so bad how it seems
I kinda like you
Please, say you like me too

[Verse 3]
Fuck it!
You're just my imagination
You're real
But don't even notice me
Pain in the ass, huh?
Nowadays I'm happy
Could be happier with you
Better than us?
I don't know
Now...
Want a ticket for my show?
No?
Gimme a hug, so
I don't want to sleep alone
No more
I'm forever here for you
Haha
Sad, huh?
I don't give a fuck

[Chorus]
Maybe it was just a dream
I kinda like you
Wasn't so lucky
I kinda like you
You don't?
Huh, I don't give a fuck!$lyrics$,
  1
)
on conflict (id) do nothing;
