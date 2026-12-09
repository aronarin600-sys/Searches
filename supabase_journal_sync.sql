-- ============================================================================
-- Eshow Trades: journal settings + publishing journal results to the website
-- Run once in Supabase → SQL Editor, AFTER supabase_journal_accounts.sql.
-- Safe to run more than once.
-- ============================================================================

-- 1. Personal journal settings (your name on the journal and downloads, colours)
CREATE TABLE IF NOT EXISTS public.journal_profile (
    user_id      UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT NULL CHECK (display_name IS NULL OR char_length(display_name) <= 60),
    theme        JSONB NULL,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.journal_profile ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.journal_profile FROM anon;
DROP POLICY IF EXISTS "Admins manage their own journal profile" ON public.journal_profile;
CREATE POLICY "Admins manage their own journal profile"
ON public.journal_profile FOR ALL TO authenticated
USING (user_id = auth.uid() AND public.is_admin())
WITH CHECK (user_id = auth.uid() AND public.is_admin());

-- 2. Which trading accounts feed the public website (Performance Tracker)
ALTER TABLE public.journal_accounts ADD COLUMN IF NOT EXISTS publish_to_site BOOLEAN NOT NULL DEFAULT false;

-- 3. Mark website days that were created from the journal
--    (only these are removed automatically when their trades are deleted;
--     days you typed in the Admin Portal are never removed by the journal)
ALTER TABLE public.daily_performance ADD COLUMN IF NOT EXISTS from_journal BOOLEAN NOT NULL DEFAULT false;

NOTIFY pgrst, 'reload schema';
SELECT 'Journal settings and website sync ready' AS result;
