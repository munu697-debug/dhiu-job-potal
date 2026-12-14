-- Applicants may submit only new applications, not preselect a review outcome.
drop policy if exists "Applicants can submit programme applications" on public.programme_applications;
create policy "Applicants can submit programme applications"
  on public.programme_applications for insert
  with check (
    (auth.uid() = applicant_id or applicant_id is null)
    and status = 'submitted'
    and internal_notes is null
    and allocated_institution is null
    and allocated_department is null
    and exists (
      select 1 from public.programme_form_configs c
      where c.programme_type = programme_applications.programme_type and c.is_open
    )
  );

drop policy if exists "Applicants can submit training applications" on public.training_programme_applications;
create policy "Applicants can submit training applications"
  on public.training_programme_applications for insert
  with check (
    (auth.uid() = applicant_id or applicant_id is null)
    and status = 'submitted'
    and internal_notes is null
    and exists (
      select 1 from public.programme_form_configs c
      where c.programme_type = 'training' and c.is_open
    )
  );
