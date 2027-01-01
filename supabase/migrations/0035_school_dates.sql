-- supabase/migrations/0035_school_dates.sql
--
-- The dates a college publishes that do not change who has class: deadlines,
-- registration, exams. Days off and schedule swaps stay in school_days
-- (migration 0020), which is what decides whether somebody is busy. Nothing
-- here does.
--
-- Every student of the college sees these on their Calendar.
--
-- Left out on purpose: what only teachers have to do (exam requests, handing in
-- grades), and courses between the semesters.
--
-- ADDING A TERM is one insert, no deploy.

create table public.school_dates (
  school     text not null,
  first_day  date not null,
  last_day   date not null,
  title      text not null,
  -- One short line under the title, where the title needs it.
  note       text,
  -- Exam days are all coloured on the Calendar. Of any other stretch only the
  -- last day is: that is the one to be on time for.
  exams      boolean not null default false,
  primary key (school, first_day, title),
  constraint school_dates_order check (last_day >= first_day),
  constraint school_dates_title check (char_length(btrim(title)) between 1 and 60),
  constraint school_dates_note check (char_length(btrim(note)) between 1 and 60)
);

alter table public.school_dates enable row level security;
create policy school_dates_select on public.school_dates for select to authenticated using (true);
revoke all on public.school_dates from anon, authenticated;
grant select on public.school_dates to authenticated;

-- ---------------------------------------------------------------------------
-- Winter 2027, day division
-- ---------------------------------------------------------------------------

-- Dawson: 2026-2027 Academic Calendar, Day Division, Winter 2027.
-- Vanier: 2026 | 2027 Academic Calendar, approved November 11, 2026,
--         https://www.vaniercollege.qc.ca/calendar
-- Exams stop for the weekend and for Patriots' Day, May 24, so they are two rows.
insert into public.school_dates (school, first_day, last_day, title, note, exams) values
  ('dawson', '2027-01-18', '2027-01-18', 'Registration ends', null, false),
  ('dawson', '2027-01-21', '2027-01-21', 'Late registration', null, false),
  ('dawson', '2027-01-27', '2027-01-27', 'Last day to change courses', null, false),
  ('dawson', '2027-02-12', '2027-02-12', 'Last day to withdraw', 'From a course or the college', false),
  ('dawson', '2027-03-01', '2027-03-01', 'Last day to apply or change program', 'For Fall 2027', false),
  ('dawson', '2027-03-12', '2027-03-12', 'Midterm assessments', null, false),
  ('dawson', '2027-03-12', '2027-03-12', 'Final exam schedule is posted', null, false),
  ('dawson', '2027-04-07', '2027-04-07', 'Last day to drop a course', 'With a mention on your transcript', false),
  ('dawson', '2027-05-18', '2027-05-18', 'Study day', null, false),
  ('dawson', '2027-05-19', '2027-05-21', 'Final exams', null, true),
  ('dawson', '2027-05-25', '2027-05-28', 'Final exams', null, true),
  ('dawson', '2027-05-31', '2027-05-31', 'Reserve exam day', null, true),
  ('vanier', '2027-01-08', '2027-01-15', 'Registration period', null, false),
  ('vanier', '2027-01-19', '2027-01-25', 'Preference course change', null, false),
  ('vanier', '2027-02-12', '2027-02-12', 'Last day to withdraw', 'From a course or the college', false),
  ('vanier', '2027-02-12', '2027-02-12', 'Grades review deadline', 'For Fall 2026 courses', false),
  ('vanier', '2027-02-15', '2027-02-19', 'Confirmation of attendance', null, false),
  ('vanier', '2027-03-01', '2027-03-01', 'Last day to apply or change program', 'For Fall 2027', false),
  ('vanier', '2027-03-19', '2027-03-19', 'Midterm assessments', null, false),
  ('vanier', '2027-04-06', '2027-04-06', 'Last day to drop a course', null, false),
  ('vanier', '2027-05-17', '2027-05-21', 'Final exams', null, true),
  ('vanier', '2027-05-25', '2027-05-26', 'Final exams', null, true),
  ('vanier', '2027-06-09', '2027-06-09', 'Summer school starts', null, false),
  ('vanier', '2027-06-14', '2027-06-18', 'Registration period', 'For returning students', false);
