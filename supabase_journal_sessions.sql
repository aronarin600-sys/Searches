-- Eshow Trades journal: remember the session (Asia / London / New York) and the Break-even tick on a trade
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
alter table public.journal_trades
  add column if not exists session text;

alter table public.journal_trades
  drop constraint if exists journal_trades_session_check;
alter table public.journal_trades
  add constraint journal_trades_session_check
  check (session is null or session in ('Asia', 'London', 'New York'));

-- your own "Break-even trade" tick (empty = worked out automatically)
alter table public.journal_trades
  add column if not exists breakeven boolean;
