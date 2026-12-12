-- Common Application: One-Year Training Programme (Mohammed VI Institute, Morocco)
CREATE TABLE IF NOT EXISTS public.training_programme_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number TEXT UNIQUE NOT NULL,
  applicant_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  intake_year INTEGER NOT NULL,
  dhiu_programme TEXT NOT NULL CHECK (dhiu_programme IN ('Hudawi', 'Zahrawiyya')),
  applicant_name TEXT NOT NULL,
  applicant_email TEXT NOT NULL,
  form_data JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN (
      'submitted',
      'under_review',
      'clarification_required',
      'shortlisted',
      'selected',
      'waitlisted',
      'not_selected'
    )
  ),
  internal_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.training_programme_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Applicants can view own training applications"
  ON public.training_programme_applications
  FOR SELECT
  USING (auth.uid() = applicant_id);

CREATE POLICY "Applicants can submit training applications"
  ON public.training_programme_applications
  FOR INSERT
  WITH CHECK (auth.uid() = applicant_id OR applicant_id IS NULL);

CREATE POLICY "Admins can manage all training applications"
  ON public.training_programme_applications
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );
