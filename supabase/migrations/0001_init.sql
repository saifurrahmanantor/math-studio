-- Mathematical Visualization Studio: saved projects and live classes.
-- Run once in the Supabase SQL editor, or with `supabase db push`.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  path text not null check (path ~ '^/[a-z0-9-]+/[a-z0-9-]+$'),
  state jsonb not null check (pg_column_size(state) < 200000),
  updated_at timestamptz not null default now()
);
create index projects_owner_idx on public.projects (owner, updated_at desc);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();

alter table public.projects enable row level security;
create policy "owners read" on public.projects for select to authenticated using (owner = (select auth.uid()));
create policy "owners add" on public.projects for insert to authenticated with check (owner = (select auth.uid()));
create policy "owners change" on public.projects for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "owners delete" on public.projects for delete to authenticated using (owner = (select auth.uid()));
revoke all on public.projects from anon;
grant select, insert, update, delete on public.projects to authenticated;

-- One row per open class. Only the teacher can touch the table.
create table public.class_sessions (
  code text primary key check (code ~ '^[A-Z0-9]{6}$'),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path text check (path ~ '^/[a-z0-9-]+/[a-z0-9-]+$'),
  state jsonb check (pg_column_size(state) < 200000),
  updated_at timestamptz not null default now()
);
create index class_sessions_owner_idx on public.class_sessions (owner);
create trigger class_touch before update on public.class_sessions for each row execute function public.touch_updated_at();

alter table public.class_sessions enable row level security;
create policy "teachers manage" on public.class_sessions for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
revoke all on public.class_sessions from anon;
grant select, insert, update, delete on public.class_sessions to authenticated;

-- Students have no table access. They can read one class, and only by its code.
-- A class left open stops answering after six hours without a change.
create function public.get_class(class_code text)
returns table (path text, state jsonb, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.path, c.state, c.updated_at from public.class_sessions c
  where c.code = upper(class_code) and c.updated_at > now() - interval '6 hours'
$$;
revoke all on function public.get_class(text) from public;
grant execute on function public.get_class(text) to anon, authenticated;
