-- Store Hudawi Unified CV Portfolio JSON on hudawi_profiles so Admins & Institutions can view/export it
ALTER TABLE public.hudawi_profiles
ADD COLUMN IF NOT EXISTS unified_cv JSONB;
