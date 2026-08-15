CREATE OR REPLACE FUNCTION public.legal_audience_matches(p_audience text, p_role text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT
    p_role = 'ADMIN'
    OR p_audience = 'ALL_USERS'
    OR p_audience = 'USER'
    OR (p_audience IN ('CREATOR','INFLUENCER') AND p_role = 'CREATOR')
    OR (p_audience IN ('BRAND','SELLER','AFFILIATE') AND p_role = 'BRAND')
$$;

CREATE OR REPLACE FUNCTION public.legal_next_statuses(p_status text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT CASE p_status
    WHEN 'DRAFT'      THEN ARRAY['IN_REVIEW','ARCHIVED']
    WHEN 'IN_REVIEW'  THEN ARRAY['APPROVED','DRAFT','ARCHIVED']
    WHEN 'APPROVED'   THEN ARRAY['PUBLISHED','ARCHIVED']
    WHEN 'PUBLISHED'  THEN ARRAY['SUPERSEDED','ARCHIVED']
    WHEN 'SUPERSEDED' THEN ARRAY['ARCHIVED']
    WHEN 'ARCHIVED'   THEN ARRAY[]::text[]
    ELSE ARRAY[]::text[]
  END
$$;

GRANT EXECUTE ON FUNCTION public.legal_audience_matches(text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.legal_next_statuses(text) TO anon, authenticated, service_role;
