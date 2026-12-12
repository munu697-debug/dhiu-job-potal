-- Seed Mohammed VI Institute, Morocco as a default approved institution
-- and One-Year Training Programme as a default published Training Programme
DO $$
DECLARE
  v_inst_id UUID;
BEGIN
  SELECT id INTO v_inst_id
  FROM public.institutions
  WHERE LOWER(name) = LOWER('Mohammed VI Institute, Morocco')
  LIMIT 1;

  IF v_inst_id IS NULL THEN
    INSERT INTO public.institutions (
      name,
      institution_type,
      description,
      official_email,
      address,
      verification_status,
      verified_at
    ) VALUES (
      'Mohammed VI Institute, Morocco',
      'institute',
      'One-Year Training Programme for eligible DHIU Hudawi and Zahrawiyya graduates, administered by the Office of Guidance and Extension Activities (OGEA).',
      'ogea@dhiu.in',
      'Morocco',
      'approved',
      now()
    )
    RETURNING id INTO v_inst_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.opportunities
    WHERE slug = 'mohammed-vi-institute-one-year-training-programme'
  ) THEN
    INSERT INTO public.opportunities (
      institution_id,
      opportunity_type,
      category,
      title,
      slug,
      description,
      location,
      work_mode,
      eligible_roles,
      application_method,
      status,
      published_at
    ) VALUES (
      v_inst_id,
      'dora',
      'Training Programme',
      'One-Year Training Programme — Mohammed VI Institute, Morocco',
      'mohammed-vi-institute-one-year-training-programme',
      'Common Application for eligible DHIU Hudawi and Zahrawiyya graduates (managed by OGEA).',
      'Morocco',
      'Residential',
      ARRAY['hudawi', 'pg_student'],
      'morocco_training',
      'published',
      now()
    );
  END IF;
END $$;
