-- Private bucket for resumes: PDF only, 5 MB. The browser uploads straight to it,
-- because a Vercel Function body is limited to 4.5 MB.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- An application row is the upload ticket. Its path holds a random UUID, works once,
-- and stops working after 30 minutes.
create function private.can_upload_resume(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.applications
    where cv_storage_path = p_name and status = 'DRAFT' and created_at > now() - interval '30 minutes'
  )
$$;

-- The background worker reads a resume only while that application is being processed.
create function private.is_processing_resume(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.applications
    where cv_storage_path = p_name
      and (status = 'SCREENING' or (status = 'DRAFT' and created_at > now() - interval '30 minutes'))
  )
$$;

-- Paths start with the organization id, so membership decides who can open a resume.
create function private.can_access_resume(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.user_id = auth.uid() and m.organization_id::text = split_part(p_name, '/', 1)
  )
$$;

revoke execute on function private.can_upload_resume(text), private.is_processing_resume(text),
  private.can_access_resume(text) from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.can_upload_resume(text), private.is_processing_resume(text) to anon, authenticated;
grant execute on function private.can_access_resume(text) to authenticated;

create policy "resume upload with ticket" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'resumes' and private.can_upload_resume(name));

-- Download only. Listing the bucket stays impossible, so paths cannot be discovered.
create policy "resume download while processing" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'resumes'
    and storage.allow_any_operation(array['object.get_authenticated', 'object.get_authenticated_info'])
    and private.is_processing_resume(name)
  );

create policy "members open resumes" on storage.objects for select to authenticated
  using (bucket_id = 'resumes' and private.can_access_resume(name));
create policy "members delete resumes" on storage.objects for delete to authenticated
  using (bucket_id = 'resumes' and private.can_access_resume(name));

-- Lets the server confirm the file really arrived before it starts processing.
create function private.resume_uploaded(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from storage.objects where bucket_id = 'resumes' and name = p_name)
$$;
revoke execute on function private.resume_uploaded(text) from public;
grant execute on function private.resume_uploaded(text) to hirepulse_app;
