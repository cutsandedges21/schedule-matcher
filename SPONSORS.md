# Sponsors

The "Where to meet" cards under Find a time, Compare and upcoming events.
Everything here runs in the Supabase SQL Editor.

## Add one

1. Save the logo as a square PNG or SVG in `public/sponsors/`, then commit and push. It has to come from our site: a logo on theirs would give them every student's IP address.
2. Run this with their details:

```sql
insert into public.sponsors
  (name, category, campus, logo_url, deal_text, link_url, address, priority, active, starts_at, ends_at)
values (
  'Corner Cafe',
  'cafe',                          -- lower case, no accents
  'vanier',                        -- or 'dawson'
  '/sponsors/corner-cafe.png',
  '10% off with student ID',       -- or null for no deal
  'https://cornercafe.example',
  '1 Main Street, Saint-Laurent',
  false,                           -- true for priority, see below
  true,                            -- false to prepare it without showing it
  '2027-01-19 00:00 America/Toronto',
  '2027-05-15 00:00 America/Toronto' -- the moment it stops, or null
);
```

A campus can have as many sponsors in a category as you like. They take turns.

## Who gets shown

- Each time the cards load, there is a draw: one card per category, three cards at most. Two cafés never show side by side.
- A priority sponsor is drawn three times as often as the others in its category, and its card always comes first.
- With more than three categories live, the draw also decides which three show.

Every sponsor you add to a category makes the other shares smaller. How often each one is on the card:

| In one category | Priority | Each of the others |
| --- | --- | --- |
| 2 sponsors, no priority | | 50% |
| 1 priority + 1 other | 75% | 25% |
| 1 priority + 2 others | 60% | 20% |
| 1 priority + 3 others | 50% | 17% |

Switch priority on or off:

```sql
update public.sponsors set priority = true  where name = 'Corner Cafe' and campus = 'vanier';
update public.sponsors set priority = false where name = 'Corner Cafe' and campus = 'vanier';
```

Sell it as "shown three times as often", not "three times the views". A student counts once a day per sponsor, so when they open the app a lot, everybody in the category gets counted and the gap in views shrinks.

## Pause and resume

```sql
update public.sponsors set active = false where name = 'Corner Cafe' and campus = 'vanier';
update public.sponsors set active = true  where name = 'Corner Cafe' and campus = 'vanier';
```

## Remove for good

This deletes their numbers too, so pull the last month first. Pausing keeps them.

```sql
delete from public.sponsors where name = 'Corner Cafe' and campus = 'vanier';
```

## Monthly numbers

Last month, for everyone:

```sql
select s.name, s.campus, m.views, m.clicks
from public.sponsors s
cross join lateral public.sponsor_monthly_stats(s.id, (date_trunc('month', now()) - interval '1 month')::date) m
order by s.campus, s.name;
```

One sponsor, one month (any day in it works):

```sql
select * from public.sponsor_monthly_stats(
  (select id from public.sponsors where name = 'Corner Cafe' and campus = 'vanier'),
  '2027-02-01'
);
```

- **View:** one student, one day, with at least half the card on screen. Opening the app ten times is still one.
- **Click:** every tap on Visit site.

Months run on Montreal time.

## Screenshots

```sql
update public.sponsors set active = true  where name = 'Demo Café';
update public.sponsors set active = false where name = 'Demo Café';
```

Vanier students see it while it is on. If another café is live the two take turns, so reload until the demo comes up.

## Before the first real sponsor

Clause 14.2 of the privacy policy promises students a notice inside the app before a change like this takes effect. The card on Home does that (`src/features/legal/PolicyNotice.tsx`), once per device. Nothing is counted until a sponsor is active, so leave the card up for a week or so before you switch the first one on.
