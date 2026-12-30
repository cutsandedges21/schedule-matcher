-- supabase/migrations/0024_sponsor_turns.sql
--
-- Several sponsors can share a category on one campus now. They take turns for
-- one card: the app draws again each time the cards load, and a priority sponsor
-- gets about three turns for everyone else's one (pickSponsors() in
-- src/domain/sponsors.ts).
--
-- Nothing changes in the counting. sponsor_events was always one row per
-- sponsor, so two cafes have two sets of monthly numbers.

drop index if exists public.sponsors_one_active_per_category;

alter table public.sponsors add column priority boolean not null default false;
