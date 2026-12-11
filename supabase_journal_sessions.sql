-- Eshow Trades journal: remember the session you ticked on a trade (Asia / London / New York)
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
alter table public.journal_trades
  add column if not exists session text;

alter table public.journal_trades
  drop constraint if exists journal_trades_session_check;
alter table public.journal_trades
  add constraint journal_trades_session_check
  check (session is null or session in ('Asia', 'London', 'New York'));
