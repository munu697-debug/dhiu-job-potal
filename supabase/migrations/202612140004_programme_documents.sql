-- Protect programme attachments with the same private document ownership model.
create table public.programme_document_links (
  id uuid primary key default gen_random_uuid(),
  programme_application_id uuid references public.programme_applications(id) on delete cascade,
  training_application_id uuid references public.training_programme_applications(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete restrict,
  check (num_nonnulls(programme_application_id, training_application_id) = 1),
  unique (programme_application_id, document_id),
  unique (training_application_id, document_id)
);
create index programme_document_links_document_idx on public.programme_document_links(document_id);
alter table public.programme_document_links enable row level security;
revoke all on public.programme_document_links from public, anon, authenticated;
grant select on public.programme_document_links to authenticated;
create policy "admin reads programme document links" on public.programme_document_links
  for select to authenticated using ((select public.is_dhiu_admin()));

create function public.link_programme_documents() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_item jsonb; v_id uuid; v_owner uuid := auth.uid();
begin
  if v_owner is null or new.applicant_id is distinct from v_owner then
    raise exception 'Sign in is required to submit programme documents';
  end if;
  for v_item in select * from jsonb_path_query(new.form_data, '$.**.documentId') loop
    v_id := (v_item #>> '{}')::uuid;
    if not exists (select 1 from public.documents where id = v_id and owner_id = v_owner and upload_status = 'uploaded') then
      raise exception 'An attached document is invalid or not uploaded';
    end if;
    if tg_table_name = 'programme_applications' then
      insert into public.programme_document_links (programme_application_id, document_id)
      values (new.id, v_id) on conflict do nothing;
    else
      insert into public.programme_document_links (training_application_id, document_id)
      values (new.id, v_id) on conflict do nothing;
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.link_programme_documents() from public, anon, authenticated;
create trigger link_programme_documents after insert on public.programme_applications
  for each row execute function public.link_programme_documents();
create trigger link_training_documents after insert on public.training_programme_applications
  for each row execute function public.link_programme_documents();
