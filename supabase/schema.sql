-- Payday sync schema for Supabase.
-- Run this once in Supabase → SQL Editor → New query.

create table if not exists public.payday_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('job', 'shift', 'holiday', 'template', 'payment', 'pot', 'settings')),
  id text not null,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  data jsonb,
  primary key (user_id, kind, id)
);

create index if not exists payday_records_user_idx
  on public.payday_records (user_id);

alter table public.payday_records enable row level security;

drop policy if exists "Users manage their own records" on public.payday_records;
create policy "Users manage their own records"
  on public.payday_records
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Self-serve account deletion, used by Settings → Privacy & data.
-- Runs as the function owner so it can remove the auth.users row; the
-- payday_records foreign key cascades and takes the synced data with it.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

-- Optional: remove old rows when an account is deleted. The auth.users
-- foreign key already cascades, so this is only a convenience view.
-- create view public.payday_record_counts as
--   select user_id, kind, count(*) from public.payday_records group by 1, 2;
