-- StudyHub private per-user data table.
-- Run in Supabase Dashboard > SQL Editor as the project owner/admin.
-- This script is safe to re-run: policies are dropped before being recreated.

create table if not exists public.studyhub_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.studyhub_data enable row level security;
alter table public.studyhub_data force row level security;

-- Do not allow unauthenticated/anon access at the SQL privilege layer.
revoke all on table public.studyhub_data from anon;
grant select, insert, update on table public.studyhub_data to authenticated;

drop policy if exists "Users can read their own StudyHub data" on public.studyhub_data;
drop policy if exists "Users can insert their own StudyHub data" on public.studyhub_data;
drop policy if exists "Users can update their own StudyHub data" on public.studyhub_data;

create policy "Users can read their own StudyHub data"
on public.studyhub_data for select to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own StudyHub data"
on public.studyhub_data for insert to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own StudyHub data"
on public.studyhub_data for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);


-- Private subject file library. The bucket is private; downloads use short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit)
values ('studyhub-files', 'studyhub-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

create table if not exists public.studyhub_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  storage_path text not null unique,
  folder text not null default 'General',
  tags text[] not null default '{}',
  mime_type text,
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);
alter table public.studyhub_files enable row level security;
revoke all on table public.studyhub_files from anon;
grant select, insert, update, delete on table public.studyhub_files to authenticated;
drop policy if exists "StudyHub files are private to owner" on public.studyhub_files;
create policy "StudyHub files are private to owner" on public.studyhub_files
for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "StudyHub storage read own files" on storage.objects;
drop policy if exists "StudyHub storage upload own files" on storage.objects;
drop policy if exists "StudyHub storage update own files" on storage.objects;
drop policy if exists "StudyHub storage delete own files" on storage.objects;
create policy "StudyHub storage read own files" on storage.objects
for select to authenticated using (bucket_id = 'studyhub-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "StudyHub storage upload own files" on storage.objects
for insert to authenticated with check (bucket_id = 'studyhub-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "StudyHub storage update own files" on storage.objects
for update to authenticated using (bucket_id = 'studyhub-files' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'studyhub-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "StudyHub storage delete own files" on storage.objects
for delete to authenticated using (bucket_id = 'studyhub-files' and (storage.foldername(name))[1] = auth.uid()::text);
