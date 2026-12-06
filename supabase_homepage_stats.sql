-- SPACFX: homepage student numbers, published manually from the Admin Portal.
-- Safe to run more than once. Anyone can read them (they are shown on the website);
-- only allowlisted admins can change them (existing site_settings rules).
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stat_students INTEGER NULL CHECK (stat_students IS NULL OR stat_students >= 0);
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stat_active   INTEGER NULL CHECK (stat_active IS NULL OR stat_active >= 0);
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stat_years    INTEGER NULL CHECK (stat_years IS NULL OR stat_years >= 0);
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS show_stats    BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stats_updated_at DATE NULL;

NOTIFY pgrst, 'reload schema';
SELECT 'Homepage stats ready' AS result;

-- Average rating (e.g. 4.8 out of 5), shown in purple on the homepage
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS stat_rating NUMERIC(2, 1) NULL CHECK (stat_rating IS NULL OR (stat_rating >= 0 AND stat_rating <= 5));
NOTIFY pgrst, 'reload schema';
SELECT 'Average rating ready' AS result;
