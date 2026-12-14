-- Programme applications belong to a signed-in, non-anonymous account.
drop policy if exists "Applicants can submit programme applications" on public.programme_applications;
create policy "Applicants can submit programme applications" on public.programme_applications
  for insert to authenticated with check (
    auth.uid() is not null and applicant_id = auth.uid()
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
    and status = 'submitted' and internal_notes is null
    and allocated_institution is null and allocated_department is null
    and exists (select 1 from public.programme_form_configs c
                where c.programme_type = programme_applications.programme_type and c.is_open)
  );

drop policy if exists "Applicants can submit training applications" on public.training_programme_applications;
create policy "Applicants can submit training applications" on public.training_programme_applications
  for insert to authenticated with check (
    auth.uid() is not null and applicant_id = auth.uid()
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
    and status = 'submitted' and internal_notes is null
    and exists (select 1 from public.programme_form_configs c
                where c.programme_type = 'training' and c.is_open)
  );
