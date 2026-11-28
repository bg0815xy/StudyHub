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
