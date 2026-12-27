-- =====================================================================
-- A5000 Studio — Supabase schema (Free plan)
-- Supabase Dashboard → SQL Editor → New query → вставь весь файл → Run.
-- Скрипт можно запускать повторно — он ничего не ломает и не удаляет данные.
-- =====================================================================

-- 1) Снимок проекта: одна строка JSON на пользователя
--    (альбомы, треки, тексты, банк панчей, настройки)
create table if not exists public.workspaces (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.workspaces enable row level security;
grant select, insert, update, delete on public.workspaces to authenticated;

drop policy if exists "own workspace read"   on public.workspaces;
drop policy if exists "own workspace insert" on public.workspaces;
drop policy if exists "own workspace update" on public.workspaces;
drop policy if exists "own workspace delete" on public.workspaces;
create policy "own workspace read"   on public.workspaces for select to authenticated using (auth.uid() = user_id);
create policy "own workspace insert" on public.workspaces for insert to authenticated with check (auth.uid() = user_id);
create policy "own workspace update" on public.workspaces for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own workspace delete" on public.workspaces for delete to authenticated using (auth.uid() = user_id);

-- 2) Приватный бакет для битов и голосовых демок: путь = <user_id>/<media_id>
--    50 МБ — максимальный размер файла на бесплатном тарифе.
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "a5000 media read own"   on storage.objects;
drop policy if exists "a5000 media insert own" on storage.objects;
drop policy if exists "a5000 media update own" on storage.objects;
drop policy if exists "a5000 media delete own" on storage.objects;
create policy "a5000 media read own"   on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "a5000 media insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "a5000 media update own" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "a5000 media delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3) (Необязательно) Нормализованные таблицы на будущее —
--    для построчной синхронизации или общего доступа команды лейбла.
create table if not exists public.albums (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null, cover_url text, release_date date,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create table if not exists public.tracks (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  album_id text references public.albums(id) on delete cascade,
  position int default 0, title text not null,
  status text check (status in ('idea','lyrics','demo','mixed')) default 'idea',
  bpm numeric, musical_key text, lyrics text default '',
  beat_media_id text, loop_a numeric, loop_b numeric,
  updated_at timestamptz default now()
);
create table if not exists public.memos (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  track_id text references public.tracks(id) on delete cascade,
  name text, media_id text, duration numeric, beat_offset numeric,
  created_at timestamptz default now()
);
create table if not exists public.bank_items (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text check (kind in ('punch','adlib','tag')) default 'punch',
  text text not null, created_at timestamptz default now()
);
do $$
declare t text;
begin
  foreach t in array array['albums','tracks','memos','bank_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Проверка: должно вернуть строки workspaces и media
select 'workspaces' as ok from information_schema.tables where table_schema='public' and table_name='workspaces'
union all
select 'media' from storage.buckets where id='media';
