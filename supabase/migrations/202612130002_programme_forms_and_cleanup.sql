-- 1. Remove Mohammed VI Institute, Morocco from institutions (and its seeded opportunity)
DELETE FROM public.opportunities
WHERE slug = 'mohammed-vi-institute-one-year-training-programme';

DELETE FROM public.institutions
WHERE LOWER(name) = LOWER('Mohammed VI Institute, Morocco');

-- 2. Admin-editable configuration for Academic Exchange, IDSP, and Training Programme
CREATE TABLE IF NOT EXISTS public.programme_form_configs (
  programme_type TEXT PRIMARY KEY CHECK (programme_type IN ('exchange', 'idsp', 'training')),
  is_open BOOLEAN NOT NULL DEFAULT true,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.programme_form_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read programme form configs"
  ON public.programme_form_configs
  FOR SELECT
  USING (true);

CREATE POLICY "Admins can manage programme form configs"
  ON public.programme_form_configs
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

INSERT INTO public.programme_form_configs (programme_type, is_open, config)
VALUES
  (
    'exchange',
    true,
    '{
      "intakeTerm": "2027 Academic Term",
      "deadline": "",
      "duration": "1 Semester",
      "eligibilityNote": "Open to eligible DHIU UG (Sem 2–5) and PG (Sem 2–3) students.",
      "benefitsNote": "As per OGEA & host university exchange circular.",
      "universities": [
        "International Islamic University Malaysia (IIUM), Malaysia",
        "Ankara University, Türkiye"
      ],
      "customQuestions": []
    }'::jsonb
  ),
  (
    'idsp',
    true,
    '{
      "cycle": "2027 Intake",
      "openingDate": "",
      "closingDate": "",
      "circularUrl": "",
      "departmentListUrl": "",
      "closedMessage": "IDSEP applications are currently closed by OGEA."
    }'::jsonb
  ),
  (
    'training',
    true,
    '{
      "intakeYear": 2027,
      "maxBatch": 30,
      "title": "One-Year Training Programme — Mohammed VI Institute, Morocco",
      "instructions": "For eligible DHIU Hudawi and Zahrawiyya graduates. Information submitted may be verified by OGEA."
    }'::jsonb
  )
ON CONFLICT (programme_type) DO NOTHING;

-- 3. Unified programme applications table (Exchange, IDSP, Training)
CREATE TABLE IF NOT EXISTS public.programme_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  programme_type TEXT NOT NULL CHECK (programme_type IN ('exchange', 'idsp', 'training')),
  reference_number TEXT UNIQUE NOT NULL,
  applicant_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  applicant_name TEXT NOT NULL,
  applicant_email TEXT NOT NULL,
  intake_label TEXT NOT NULL,
  form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'submitted',
  allocated_institution TEXT,
  allocated_department TEXT,
  internal_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.programme_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Applicants can view own programme applications"
  ON public.programme_applications
  FOR SELECT
  USING (auth.uid() = applicant_id);

CREATE POLICY "Applicants can submit programme applications"
  ON public.programme_applications
  FOR INSERT
  WITH CHECK (auth.uid() = applicant_id OR applicant_id IS NULL);

CREATE POLICY "Admins can manage all programme applications"
  ON public.programme_applications
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );
