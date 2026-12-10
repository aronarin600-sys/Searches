-- ============================================================================
-- Eshow Trades: day notes + tags for the journal's Trades page
-- ("+" and "View note" on each day card). Private: only you, as admin, can
-- read or change them. Run once in Supabase → SQL Editor, AFTER
-- supabase_journal_sync.sql. Safe to run more than once.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.journal_day_notes (
    user_id    UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    day        DATE NOT NULL,
    note       TEXT NULL CHECK (note IS NULL OR char_length(note) <= 8000),
    tags       TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 20),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, day)
);
ALTER TABLE public.journal_day_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.journal_day_notes FROM anon;
DROP POLICY IF EXISTS "Admins manage their own day notes" ON public.journal_day_notes;
CREATE POLICY "Admins manage their own day notes"
ON public.journal_day_notes FOR ALL TO authenticated
USING (user_id = auth.uid() AND public.is_admin())
WITH CHECK (user_id = auth.uid() AND public.is_admin());

NOTIFY pgrst, 'reload schema';
SELECT 'Day notes ready' AS result;
