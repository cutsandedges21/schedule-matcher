-- supabase/migrations/0028_sign_in_codes.sql
--
-- Staying signed in when an iPhone gets a second copy of the app.
--
-- A home-screen app has storage of its own, so adding the app again (the only
-- way to change its icon there) used to mean signing in again. Safari's cookies
-- are the one thing a new copy starts with, so it is given a code in one:
--
--   create_sign_in_code()    the signed-in copy asks for a code, for itself only
--   claim_sign_in_code()     the server swaps it for the account, once
--
-- The swap is supabase/functions/continue-sign-in. A code is as good as being
-- signed in, so it is 244 random bits, works once, lasts 30 minutes, and only
-- its hash is kept.
-- (0027 is the coursework one, still on its own branch.)

create table public.sign_in_codes (
  code_hash   text primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 minutes'
);

create index sign_in_codes_user_idx on public.sign_in_codes (user_id, created_at desc);

-- No policies: nobody reads or writes it except through the two functions.
alter table public.sign_in_codes enable row level security;
revoke all on public.sign_in_codes from anon, authenticated;

create or replace function public.create_sign_in_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  delete from public.sign_in_codes where expires_at <= now();
  -- A screen left open asks again now and then; the last few stay good.
  delete from public.sign_in_codes
   where user_id = auth.uid()
     and code_hash not in (
       select code_hash from public.sign_in_codes
        where user_id = auth.uid()
        order by created_at desc
        limit 3);

  insert into public.sign_in_codes (code_hash, user_id)
  values (encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), auth.uid());
  return v_code;
end;
$$;

/** Deletes as it reads, so two copies with the same code cannot both get in. */
create or replace function public.claim_sign_in_code(p_code text)
returns text
language sql
security definer
set search_path = public
as $$
  with used as (
    delete from public.sign_in_codes
     where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex')
    returning user_id, expires_at
  )
  select u.email::text
    from used join auth.users u on u.id = used.user_id
   where used.expires_at > now();
$$;

revoke execute on function public.create_sign_in_code() from public, anon;
grant execute on function public.create_sign_in_code() to authenticated;
revoke execute on function public.claim_sign_in_code(text) from public, anon, authenticated;
grant execute on function public.claim_sign_in_code(text) to service_role;
