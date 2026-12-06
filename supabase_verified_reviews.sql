-- SPACFX: the public can only read reviews that are published AND verified.
-- Safe to run more than once.
DROP POLICY IF EXISTS "Public can view published reviews" ON public.student_reviews;
CREATE POLICY "Public can view published reviews"
ON public.student_reviews
FOR SELECT
TO anon, authenticated
USING (publication_status = 'Published' AND is_verified = true);

NOTIFY pgrst, 'reload schema';
SELECT 'Only verified reviews are public now' AS result;
