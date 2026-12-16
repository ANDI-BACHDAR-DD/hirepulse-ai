-- Access model
--   hirepulse_app     the server's login role. Used for public and background work.
--   hirepulse_member  no login. The server switches to it (SET LOCAL ROLE) for every
--                     dashboard query, so row-level security decides what an HR user sees.
--   anon, authenticated  Supabase's browser roles. They get no access to any table:
--                     a leaked browser key cannot read a single row through the Data API.

do $$ begin
  if not exists (select from pg_roles where rolname = 'hirepulse_member') then
    create role hirepulse_member nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'hirepulse_app') then
    create role hirepulse_app login noinherit;
  end if;
end $$;
grant hirepulse_member to hirepulse_app;

revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

grant usage on schema public, private to hirepulse_app, hirepulse_member;

-- The signed-in user, set by the server for the current transaction only.
create function private.uid() returns uuid language sql stable set search_path = '' as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

-- SECURITY DEFINER so a policy on organization_members can ask about membership
-- without triggering itself recursively.
create function private.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org and user_id = private.uid()
  )
$$;

create function private.is_owner(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = p_org and m.user_id = private.uid()
      and m.role = 'OWNER' and not o.is_demo
  )
$$;

create function private.shares_organization(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = private.uid() or exists (
    select 1 from public.organization_members mine
    join public.organization_members theirs using (organization_id)
    where mine.user_id = private.uid() and theirs.user_id = p_user
  )
$$;

alter table public.profiles             enable row level security;
alter table public.organizations        enable row level security;
alter table public.organization_members enable row level security;
alter table public.jobs                 enable row level security;
alter table public.applications         enable row level security;
alter table public.interviews           enable row level security;
alter table public.interview_messages   enable row level security;
alter table private.rate_limits         enable row level security;

-- HR users -----------------------------------------------------------------
grant select on public.profiles, public.organizations, public.organization_members, public.jobs,
  public.applications, public.interviews, public.interview_messages to hirepulse_member;
grant update (full_name) on public.profiles to hirepulse_member;
grant update (name) on public.organizations to hirepulse_member;
grant insert, delete on public.organization_members to hirepulse_member;
grant insert, update, delete on public.jobs to hirepulse_member;
grant update (status, shortlisted, processing_error) on public.applications to hirepulse_member;

create policy member_read on public.profiles for select to hirepulse_member
  using (private.shares_organization(id));
create policy member_update on public.profiles for update to hirepulse_member
  using (id = private.uid()) with check (id = private.uid());

create policy member_read on public.organizations for select to hirepulse_member
  using (private.is_member(id));
create policy owner_update on public.organizations for update to hirepulse_member
  using (private.is_owner(id)) with check (private.is_owner(id));

create policy member_read on public.organization_members for select to hirepulse_member
  using (private.is_member(organization_id));
create policy owner_add on public.organization_members for insert to hirepulse_member
  with check (private.is_owner(organization_id) and role = 'ADMIN');
create policy owner_remove on public.organization_members for delete to hirepulse_member
  using (private.is_owner(organization_id) and role = 'ADMIN');

create policy member_all on public.jobs for all to hirepulse_member
  using (private.is_member(organization_id)) with check (private.is_member(organization_id));

create policy member_read on public.applications for select to hirepulse_member
  using (status <> 'DRAFT' and private.is_member(organization_id));
create policy member_update on public.applications for update to hirepulse_member
  using (status <> 'DRAFT' and private.is_member(organization_id))
  with check (private.is_member(organization_id));

create policy member_read on public.interviews for select to hirepulse_member
  using (private.is_member(organization_id));
create policy member_read on public.interview_messages for select to hirepulse_member
  using (private.is_member(organization_id));

-- The server ----------------------------------------------------------------
grant select, insert, update, delete on all tables in schema public to hirepulse_app;
create policy server_all on public.profiles             for all to hirepulse_app using (true) with check (true);
create policy server_all on public.organizations        for all to hirepulse_app using (true) with check (true);
create policy server_all on public.organization_members for all to hirepulse_app using (true) with check (true);
create policy server_all on public.jobs                 for all to hirepulse_app using (true) with check (true);
create policy server_all on public.applications         for all to hirepulse_app using (true) with check (true);
create policy server_all on public.interviews           for all to hirepulse_app using (true) with check (true);
create policy server_all on public.interview_messages   for all to hirepulse_app using (true) with check (true);

revoke execute on all functions in schema private from public;
grant execute on function private.uid(), private.is_member(uuid), private.is_owner(uuid),
  private.shares_organization(uuid) to hirepulse_app, hirepulse_member;
grant execute on function private.hit_rate_limit(text, integer, integer) to hirepulse_app;
grant select, delete on private.rate_limits to hirepulse_app;
create policy server_all on private.rate_limits for all to hirepulse_app using (true) with check (true);
