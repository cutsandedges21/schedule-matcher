-- scripts/seed-coursework.sql
--
-- Made-up tests and due dates for a TEST account, to demo the screens without
-- showing anybody's real ones. Dates are counted from today, so run it again on
-- the day of the demo. It replaces whatever coursework that account has.
--
-- 1. Change the username on the line marked below.
-- 2. Run it in the Supabase SQL Editor.
--
-- To take it away again: "Remove my Omnivox data" on the page itself.

do $$
declare
  v_username text := 'CHANGE-ME';  -- <-- the test account
  v_user uuid;
  v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if v_username = 'moss' then
    raise exception 'That is the real account. Use a test account.';
  end if;
  select id into v_user from public.profiles where username = v_username;
  if v_user is null then
    raise exception 'No account called %', v_username;
  end if;

  insert into public.coursework_sync (user_id, enabled, status, last_ok_at, last_try_at)
  values (v_user, true, 'ok', now() - interval '2 hours', now() - interval '2 hours')
  on conflict (user_id) do update set
    enabled = true, status = 'ok', last_ok_at = excluded.last_ok_at, last_try_at = excluded.last_try_at;

  delete from public.coursework where user_id = v_user;
  insert into public.coursework (user_id, source_id, kind, title, course_name, course_code, section, due_at, all_day, done_at)
  select v_user, 'demo:' || n, kind, title, course, code, '00001',
         (v_today + days + at_time) at time zone 'America/Toronto', at_time = '00:00', done
  from (values
    (1, 'test',       'Test 1: limits and derivatives',  'Calculus 2',           '201-NYB', 1,  time '10:00', null::timestamptz),
    (2, 'assignment', 'Essay outline',                   'English',              '603-101', 4,  time '23:59', null),
    (3, 'assignment', 'Lab report 2',                    'Organic Chemistry',    '202-HTL', 5,  time '17:00', null),
    (4, 'test',       'Examen de mi-session : compréhension de texte et production écrite', 'Français, langue seconde et littérature québécoise', '602-102', 9, time '00:00', null),
    (5, 'test',       'Quiz 3',                          'Human Biology',        '101-921', 12, time '13:30', null),
    (6, 'assignment', 'Group presentation',              'Knowledge and Media',  '345-101', 23, time '08:30', null),
    (7, 'assignment', 'Reading response 1',              'English',              '603-101', -2, time '23:59', now() - interval '3 days')
  ) as demo(n, kind, title, course, code, days, at_time, done);
end $$;
