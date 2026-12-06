-- ============================================================================
-- SPACFX: security hardening
-- Run once in Supabase → SQL Editor. Safe to run more than once.
-- Requires the earlier setup (admin_users / is_admin()).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. CONTACT FORM: only sensible sizes and a real-looking email address
--    (stops someone pushing huge or junk messages into your inbox table)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can submit contact inquiry" ON public.contact_inquiries;
CREATE POLICY "Anyone can submit contact inquiry"
ON public.contact_inquiries
FOR INSERT
TO anon, authenticated
WITH CHECK (
    status = 'New'
    AND char_length(btrim(name)) BETWEEN 2 AND 80
    AND char_length(email) BETWEEN 5 AND 254
    AND email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    AND char_length(subject) BETWEEN 1 AND 120
    AND char_length(btrim(message)) BETWEEN 5 AND 4000
);

-- ---------------------------------------------------------------------------
-- 2. FLOOD PROTECTION for the two public forms
--    Contact form: max 20 messages per 10 minutes (whole site), and the same
--    email cannot send the same message twice within 24 hours.
--    Reviews: max 10 visitor reviews per 10 minutes (whole site).
--    Admins are never limited.
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS contact_inquiries_created_idx ON public.contact_inquiries (created_at);
CREATE INDEX IF NOT EXISTS student_reviews_created_idx ON public.student_reviews (created_at);

CREATE OR REPLACE FUNCTION public.limit_public_submissions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    recent INTEGER;
BEGIN
    IF public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_TABLE_NAME = 'contact_inquiries' THEN
        SELECT count(*) INTO recent FROM public.contact_inquiries
        WHERE created_at > now() - interval '10 minutes';
        IF recent >= 20 THEN
            RAISE EXCEPTION 'SPACFX_RATE_LIMIT' USING ERRCODE = 'P0001';
        END IF;
        IF EXISTS (
            SELECT 1 FROM public.contact_inquiries
            WHERE lower(email) = lower(NEW.email)
              AND message = NEW.message
              AND created_at > now() - interval '24 hours'
        ) THEN
            RAISE EXCEPTION 'SPACFX_DUPLICATE' USING ERRCODE = 'P0001';
        END IF;
    ELSE
        SELECT count(*) INTO recent FROM public.student_reviews
        WHERE submitted_by_visitor = true
          AND created_at > now() - interval '10 minutes';
        IF recent >= 10 THEN
            RAISE EXCEPTION 'SPACFX_RATE_LIMIT' USING ERRCODE = 'P0001';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.limit_public_submissions() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_limit_contact_inquiries ON public.contact_inquiries;
CREATE TRIGGER trg_limit_contact_inquiries
BEFORE INSERT ON public.contact_inquiries
FOR EACH ROW EXECUTE FUNCTION public.limit_public_submissions();

DROP TRIGGER IF EXISTS trg_limit_student_reviews ON public.student_reviews;
CREATE TRIGGER trg_limit_student_reviews
BEFORE INSERT ON public.student_reviews
FOR EACH ROW EXECUTE FUNCTION public.limit_public_submissions();

-- ---------------------------------------------------------------------------
-- 3. REVIEWS: visitors get only what the website shows.
--    A hidden name (student chose not to show it) never leaves the database.
--    The website reads reviews through this function instead of the table.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_reviews()
RETURNS TABLE (
    id UUID,
    student_name TEXT,
    allow_name BOOLEAN,
    is_verified BOOLEAN,
    rating INTEGER,
    review_text TEXT,
    location_or_batch TEXT,
    review_date DATE,
    created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT r.id,
           CASE WHEN r.allow_name IS DISTINCT FROM false THEN r.student_name ELSE NULL END,
           r.allow_name,
           r.is_verified,
           r.rating,
           r.review_text,
           r.location_or_batch,
           r.review_date,
           r.created_at
    FROM public.student_reviews r
    WHERE r.publication_status = 'Published'
      AND r.is_verified = true
    ORDER BY r.created_at DESC
    LIMIT 100;
$$;
REVOKE ALL ON FUNCTION public.get_public_reviews() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_reviews() TO anon, authenticated;

-- Visitors no longer read the reviews table directly (admins still can).
DROP POLICY IF EXISTS "Public can view published reviews" ON public.student_reviews;

NOTIFY pgrst, 'reload schema';
SELECT 'Security hardening ready' AS result;
