-- Phase 7: Private CV & document metadata, application_documents version pinning, and RLS.
-- Apply after Phase 2-6 migrations in the same Supabase project.

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  object_key text not null unique,
  document_type text not null check (
    document_type in ('cv', 'certificate', 'transcript', 'identity_document', 'other')
  ),
  original_filename text not null check (length(btrim(original_filename)) between 1 and 255),
  mime_type text not null check (
    mime_type in (
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png'
    )
  ),
  file_size bigint not null check (file_size > 0 and file_size <= 9437184),
  upload_status text not null default 'pending' check (upload_status in ('pending', 'uploaded', 'failed')),
  created_at timestamptz not null default now()
);

create index documents_owner_idx on public.documents(owner_id, created_at desc);

create table public.application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (application_id, document_id)
);

create index application_documents_app_idx on public.application_documents(application_id);
create index application_documents_doc_idx on public.application_documents(document_id);

alter table public.documents enable row level security;
alter table public.application_documents enable row level security;

revoke all on public.documents, public.application_documents from anon, authenticated;
grant select on public.documents, public.application_documents to authenticated;

create policy "owner reads own documents" on public.documents
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "institution reads applicant documents" on public.documents
  for select to authenticated
  using (
    exists (
      select 1 from public.application_documents ad
      join public.applications a on a.id = ad.application_id
      join public.opportunities o on o.id = a.opportunity_id
      join public.institution_members m on m.institution_id = o.institution_id
      where ad.document_id = documents.id and m.user_id = (select auth.uid())
    )
  );

create policy "admin reads all documents" on public.documents
  for select to authenticated
  using ((select public.is_dhiu_admin()));

create policy "applicant reads own application documents" on public.application_documents
  for select to authenticated
  using (
    exists (
      select 1 from public.applications a
      where a.id = application_documents.application_id and a.applicant_id = (select auth.uid())
    )
  );

create policy "institution reads own applicants documents" on public.application_documents
  for select to authenticated
  using (
    exists (
      select 1 from public.applications a
      join public.opportunities o on o.id = a.opportunity_id
      join public.institution_members m on m.institution_id = o.institution_id
      where a.id = application_documents.application_id and m.user_id = (select auth.uid())
    )
  );

create policy "admin reads all application documents" on public.application_documents
  for select to authenticated
  using ((select public.is_dhiu_admin()));

-- Delete an unused document (refuses if still referenced by any submitted application).
create function public.delete_unused_document(p_document_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_doc public.documents%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in is required';
  end if;

  select * into v_doc from public.documents where id = p_document_id;
  if not found or v_doc.owner_id <> v_user then
    raise exception 'Document not found';
  end if;

  if exists (select 1 from public.application_documents where document_id = p_document_id) then
    raise exception 'This document is attached to a submitted application and cannot be deleted';
  end if;

  delete from public.documents where id = p_document_id;
  return v_doc.object_key;
end;
$$;

revoke all on function public.delete_unused_document(uuid) from public, anon;
grant execute on function public.delete_unused_document(uuid) to authenticated;

-- Extend submit_application to optionally attach uploaded document IDs.
drop function if exists public.submit_application(uuid, text);

create function public.submit_application(
  p_opportunity_id uuid,
  p_cover_letter text default null,
  p_document_ids uuid[] default '{}'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_verified boolean := false;
  v_opp public.opportunities%rowtype;
  v_inst_status text;
  v_app_id uuid;
  v_doc_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in is required to apply';
  end if;

  select r.role into v_role
  from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.user_id = v_user and p.account_status = 'active';

  if v_role not in ('hudawi', 'degree_student', 'pg_student') or v_role is null then
    raise exception 'Only Hudawi, Degree, and PG student accounts can apply';
  end if;

  if v_role = 'hudawi' then
    select (verification_status = 'approved') into v_verified
    from public.hudawi_profiles where user_id = v_user;
  else
    select (verification_status = 'approved') into v_verified
    from public.student_profiles where user_id = v_user;
  end if;

  if not coalesce(v_verified, false) then
    raise exception 'Complete DHIU verification before submitting an application';
  end if;

  select * into v_opp from public.opportunities where id = p_opportunity_id;
  if not found or v_opp.status <> 'published' then
    raise exception 'This opportunity is not open for applications';
  end if;

  select verification_status into v_inst_status
  from public.institutions where id = v_opp.institution_id;

  if v_inst_status <> 'approved' then
    raise exception 'This institution is not currently active';
  end if;

  if v_opp.deadline is not null and v_opp.deadline < now() then
    raise exception 'The application deadline has passed';
  end if;

  if not (v_role = any(v_opp.eligible_roles)) then
    raise exception 'Your account category is not eligible for this opportunity';
  end if;

  if exists (
    select 1 from public.applications
    where opportunity_id = p_opportunity_id and applicant_id = v_user
  ) then
    raise exception 'You have already applied for this opportunity';
  end if;

  insert into public.applications (opportunity_id, applicant_id, cover_letter, status)
  values (
    p_opportunity_id,
    v_user,
    nullif(btrim(coalesce(p_cover_letter, '')), ''),
    'submitted'
  )
  returning id into v_app_id;

  if p_document_ids is not null then
    foreach v_doc_id in array p_document_ids loop
      if not exists (
        select 1 from public.documents
        where id = v_doc_id and owner_id = v_user and upload_status = 'uploaded'
      ) then
        raise exception 'Selected document is invalid or not uploaded';
      end if;

      insert into public.application_documents (application_id, document_id)
      values (v_app_id, v_doc_id)
      on conflict (application_id, document_id) do nothing;
    end loop;
  end if;

  insert into public.application_events (application_id, actor_id, previous_status, new_status, notes)
  values (v_app_id, v_user, null, 'submitted', 'Application submitted');

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_user, 'application_submitted', 'application', v_app_id, null,
    jsonb_build_object('opportunity_id', p_opportunity_id, 'status', 'submitted', 'document_count', coalesce(array_length(p_document_ids, 1), 0))
  );

  return v_app_id;
end;
$$;

revoke all on function public.submit_application(uuid, text, uuid[]) from public, anon;
grant execute on function public.submit_application(uuid, text, uuid[]) to authenticated;

notify pgrst, 'reload schema';
