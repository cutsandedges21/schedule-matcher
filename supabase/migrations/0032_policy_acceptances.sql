-- supabase/migrations/0032_policy_acceptances.sql
--
-- Who accepted which version of the privacy policy and the terms, and when.
--
-- A new student reads both to the end before making a profile
-- (src/features/legal/AcceptDocuments.tsx). The rows are the proof of that, so
-- they are only ever added: there is no way to change or delete one, and the
-- time is the database's. They go with the account.
--
-- The version is LEGAL_VERSION in src/features/legal/LegalLayout.tsx.

create table public.policy_acceptances (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document     text not null check (document in ('privacy', 'terms')),
  version      date not null check (version >= date '2026-12-01'),
  -- The one they had on the screen. The two are not the same text.
  language     text not null check (language in ('en', 'fr')),
  accepted_at  timestamptz not null default now(),
  primary key (user_id, document, version)
);

alter table public.policy_acceptances enable row level security;
revoke all on public.policy_acceptances from anon, authenticated;
grant select on public.policy_acceptances to authenticated;
-- Not the time, nor whose it is.
grant insert (document, version, language) on public.policy_acceptances to authenticated;

create policy "read your own acceptances" on public.policy_acceptances
  for select to authenticated
  using (user_id = (select auth.uid()));

-- New wording may carry the day it starts on. Nothing further off is a real version.
create policy "accept for yourself" on public.policy_acceptances
  for insert to authenticated
  with check (user_id = (select auth.uid()) and version <= current_date + 90);
