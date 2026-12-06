-- ============================================================================
-- Eshow Trades: private trading journal (trades imported from MT5 reports)
-- Run once in Supabase → SQL Editor. Safe to run more than once.
-- Requires the earlier setup (admin_users / is_admin()).
-- Only allowlisted admins can read, add, change or delete these trades.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.journal_trades (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    position_id  TEXT NULL,                       -- MT5 position number (stops duplicate imports)
    open_time    TIMESTAMP NOT NULL,              -- broker (MT5 server) time, exactly as in the report
    close_time   TIMESTAMP NOT NULL,
    symbol       TEXT NOT NULL CHECK (char_length(symbol) BETWEEN 1 AND 30),
    side         TEXT NOT NULL CHECK (side IN ('Buy', 'Sell')),
    volume       NUMERIC(14, 2) NULL,
    open_price   NUMERIC(18, 6) NULL,
    close_price  NUMERIC(18, 6) NULL,
    sl           NUMERIC(18, 6) NULL,
    tp           NUMERIC(18, 6) NULL,
    commission   NUMERIC(14, 2) NOT NULL DEFAULT 0,
    swap         NUMERIC(14, 2) NOT NULL DEFAULT 0,
    profit       NUMERIC(14, 2) NOT NULL DEFAULT 0, -- gross profit from MT5 (net = profit + commission + swap)
    r_multiple   NUMERIC(8, 2) NULL,
    notes        TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 4000),
    source       TEXT NOT NULL DEFAULT 'mt5' CHECK (source IN ('mt5', 'manual')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (close_time >= open_time)
);

CREATE UNIQUE INDEX IF NOT EXISTS journal_trades_position_uidx ON public.journal_trades (position_id);
CREATE INDEX IF NOT EXISTS journal_trades_close_idx ON public.journal_trades (close_time);

ALTER TABLE public.journal_trades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.journal_trades FROM anon;

DROP POLICY IF EXISTS "Only admins can use the journal" ON public.journal_trades;
CREATE POLICY "Only admins can use the journal"
ON public.journal_trades
FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- keep updated_at current when a trade is edited
CREATE OR REPLACE FUNCTION public.journal_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_journal_touch ON public.journal_trades;
CREATE TRIGGER trg_journal_touch
BEFORE UPDATE ON public.journal_trades
FOR EACH ROW EXECUTE FUNCTION public.journal_touch_updated_at();

NOTIFY pgrst, 'reload schema';
SELECT 'Journal ready' AS result;
