-- First signup: create the profile, a default organization and the OWNER membership
-- in the same transaction as the auth user, so a half-created account cannot exist.

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(new.email, '@', 1)), 60);
  v_slug text;
  v_org  uuid;
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, lower(new.email), v_name, new.raw_user_meta_data ->> 'avatar_url');

  -- The demo account joins the seeded workspace instead of getting its own.
  if coalesce(new.raw_app_meta_data ->> 'demo', '') = 'true' then
    return new;
  end if;

  v_slug := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
  if v_slug = '' then v_slug := 'tim'; end if;
  v_slug := v_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.organizations (name, slug, owner_id)
  values ('Tim ' || v_name, v_slug, new.id) returning id into v_org;
  insert into public.organization_members (organization_id, user_id, role)
  values (v_org, new.id, 'OWNER');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Everyone who presses "Coba demo" shares one account. Without this, any visitor
-- could change its password or email and lock the next visitor out.
create function private.protect_demo_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(old.raw_app_meta_data ->> 'demo', '') = 'true' and (
       new.encrypted_password is distinct from old.encrypted_password
    or new.email              is distinct from old.email
    or coalesce(new.email_change, '') <> ''
    or coalesce(new.phone_change, '') <> '') then
    raise exception 'The demo account cannot be changed';
  end if;
  return new;
end $$;

create trigger protect_demo_user before update on auth.users
  for each row execute function private.protect_demo_user();

revoke execute on function private.handle_new_user(), private.protect_demo_user() from public;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.handle_new_user(), private.protect_demo_user() to supabase_auth_admin;
