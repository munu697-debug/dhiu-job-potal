-- Allow applicants to update their own programme/training applications before admin approval,
-- and expand training_programme_applications status check to include pending, approved, rejected.

alter table public.training_programme_applications
  drop constraint if exists training_programme_applications_status_check;

alter table public.training_programme_applications
  add constraint training_programme_applications_status_check check (
    status in (
      'submitted',
      'pending',
      'under_review',
      'clarification_required',
      'shortlisted',
      'selected',
      'waitlisted',
      'not_selected',
      'approved',
      'rejected'
    )
  );

drop policy if exists "Applicants can update own programme applications" on public.programme_applications;
create policy "Applicants can update own programme applications"
  on public.programme_applications
  for update
  using (
    auth.uid() = applicant_id
    and status not in ('approved', 'selected', 'allocated')
  )
  with check (
    auth.uid() = applicant_id
    and status not in ('approved', 'selected', 'allocated')
    and allocated_institution is null
    and allocated_department is null
  );

drop policy if exists "Applicants can update own training applications" on public.training_programme_applications;
create policy "Applicants can update own training applications"
  on public.training_programme_applications
  for update
  using (
    auth.uid() = applicant_id
    and status not in ('approved', 'selected')
  )
  with check (
    auth.uid() = applicant_id
    and status not in ('approved', 'selected')
  );
