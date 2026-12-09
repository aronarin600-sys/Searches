-- ============================================================================
-- Eshow Trades: multiple trading accounts for the private journal
-- Run once in Supabase → SQL Editor, AFTER supabase_journal.sql.
-- Safe to run more than once. Only allowlisted admins can use these tables.
-- Existing trades are kept and moved into a first account ("Main account").
-- ============================================================================

-- 1. Trading accounts
CREATE TABLE IF NOT EXISTS public.journal_accounts (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name             TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
    broker           TEXT NULL CHECK (broker IS NULL OR char_length(broker) <= 60),
    account_number   TEXT NULL CHECK (account_number IS NULL OR char_length(account_number) <= 40),
    starting_capital NUMERIC(14, 2) NULL CHECK (starting_capital IS NULL OR starting_capital > 0),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.journal_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.journal_accounts FROM anon;
DROP POLICY IF EXISTS "Only admins can use journal accounts" ON public.journal_accounts;
CREATE POLICY "Only admins can use journal accounts"
ON public.journal_accounts FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 2. Deposits / withdrawals per account (used for the % view)
CREATE TABLE IF NOT EXISTS public.journal_flows (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id  UUID NOT NULL REFERENCES public.journal_accounts(id) ON DELETE CASCADE,
    flow_date   DATE NOT NULL,
    amount      NUMERIC(14, 2) NOT NULL CHECK (amount <> 0),
    note        TEXT NULL CHECK (note IS NULL OR char_length(note) <= 120),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS journal_flows_account_idx ON public.journal_flows (account_id, flow_date);
ALTER TABLE public.journal_flows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.journal_flows FROM anon;
DROP POLICY IF EXISTS "Only admins can use journal flows" ON public.journal_flows;
CREATE POLICY "Only admins can use journal flows"
ON public.journal_flows FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 3. Each trade belongs to an account (deleting an account deletes its trades)
ALTER TABLE public.journal_trades
    ADD COLUMN IF NOT EXISTS account_id UUID NULL REFERENCES public.journal_accounts(id) ON DELETE CASCADE;

-- 4. Move trades that have no account yet into a first account.
--    It copies the starting capital and deposits/withdrawals from the website
--    tracker (Admin Portal) when those exist.
DO $$
DECLARE
    acc UUID;
    cap NUMERIC;
BEGIN
    IF EXISTS (SELECT 1 FROM public.journal_trades WHERE account_id IS NULL) THEN
        SELECT id INTO acc FROM public.journal_accounts ORDER BY created_at LIMIT 1;
        IF acc IS NULL THEN
            IF to_regclass('public.trading_account') IS NOT NULL THEN
                EXECUTE 'SELECT starting_capital FROM public.trading_account WHERE id = 1' INTO cap;
            END IF;
            INSERT INTO public.journal_accounts (name, starting_capital)
            VALUES ('Main account', cap) RETURNING id INTO acc;
            IF to_regclass('public.capital_flows') IS NOT NULL THEN
                EXECUTE 'INSERT INTO public.journal_flows (account_id, flow_date, amount, note)
                         SELECT $1, flow_date, amount, left(note, 120) FROM public.capital_flows'
                USING acc;
            END IF;
        END IF;
        UPDATE public.journal_trades SET account_id = acc WHERE account_id IS NULL;
    END IF;
END;
$$;

-- 5. The same MT5 position number may appear in different accounts
DROP INDEX IF EXISTS public.journal_trades_position_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS journal_trades_account_position_uidx
    ON public.journal_trades (account_id, position_id);
CREATE INDEX IF NOT EXISTS journal_trades_account_idx ON public.journal_trades (account_id, close_time);

NOTIFY pgrst, 'reload schema';
SELECT 'Journal accounts ready' AS result;
