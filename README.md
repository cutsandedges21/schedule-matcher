# Schedule Matcher

Upload a screenshot of your class schedule, correct anything the reader misses,
and share a real weekly schedule with friends.

## Setup

```bash
npm install
cp .env.local.example .env.local   # fill in your Supabase URL and anon key
npm run dev
```

## Supabase

Apply the migrations in `supabase/migrations/` in numeric order — either via
`npx supabase db push`, or by pasting them into the dashboard SQL Editor.

```bash
export SUPABASE_ACCESS_TOKEN=sbp_...          # account/tokens in the dashboard

# Account deletion, route 2 of 2 (optional if migration 0005 is applied —
# see "Deleting an account" below). Uses the supported admin API.
npx supabase functions deploy delete-account --project-ref <ref>

# Prove a non-friend cannot read another student's schedule. Run this after
# ANY change to a policy or to are_friends.
node scripts/run-sql.mjs <ref> supabase/tests/rls_check.sql
```

`scripts/run-sql.mjs` goes through the Management API, so it needs only the
access token — no database password and no local `psql`.

### Reading a screenshot

A screenshot is read on the student's own device and sent nowhere. The privacy
policy says so (4.1 and 4.2), and so does the upload page: a reader on a server
cannot come back without changing both, in both languages, and asking everyone
to accept again.

`src/domain/ocrSchedule.ts` runs tesseract.js twice, once to find the days and
the hours, and once on the class boxes that `src/domain/scheduleReader.ts`
measured. It reads Omnivox's week, Omnivox's short version, most calendar apps,
and lists that go day by day, in English and French, light or dark. What it
cannot read it says, and the student types next to their own picture.

- **Its files come from this site**, not from tesseract.js's usual servers:
  the code through `readerFiles` in `vite.config.ts`, and the words from
  `public/reader/eng.traineddata.gz` (`@tesseract.js-data/eng` 1.0.0,
  `4.0.0_best_int`).
- **Times are measured, never estimated.** Anything it could not place becomes a
  warning on the review page. Keep it that way: a class missing in silence is
  worse than one the student has to add.
- **Older versions sent hard pictures to Google's Gemini** through an Edge
  Function, `extract-schedule`. If it is still deployed, delete it and its keys:

  ```bash
  npx supabase functions delete extract-schedule --project-ref <ref>
  npx supabase secrets unset GEMINI_API_KEYS GEMINI_API_KEY --project-ref <ref>
  ```

  `extraction_log` holds when it was used. Nothing writes to it any more.

### Google auth

Two different URL settings, and conflating them is the usual cause of a broken
sign-in:

- **Google Cloud → Credentials → Authorized redirect URIs** must be the
  *Supabase* callback, `https://<ref>.supabase.co/auth/v1/callback`. This never
  changes.
- **Supabase → Auth → URL Configuration → Redirect URLs** are your *app*
  origins. Sign-in preserves the path the user was trying to reach (so invite
  links survive OAuth), which means these need the `/**` wildcard:
  `http://localhost:5173/**`, `https://<app>.vercel.app/**`.

  This list is checked on the way *back*, not on the way out: an origin that is
  missing still gets you a normal Google sign-in page, and only then does the
  callback quietly redirect to the Site URL instead of where you started. It
  reads as "Google sign-in is broken" rather than as a config problem. If Vite
  ever prints `Port 5173 is in use, trying another one`, you are on 5174 and
  will hit exactly this — add the ports you actually use, or kill the stray
  server.

Sign-in passes `prompt=select_account` (`src/features/auth/LoginPage.tsx`).
Without it, signing out and tapping "Continue with Google" lands you straight
back in the account you just left: our session is gone, but Google's cookie is
not, so Google silently re-authorises its one signed-in user. On a shared
phone that makes a second account unreachable.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm test` | Domain unit tests |
| `npm run build` | Type check and production build |
| `npm run icons` | Redraw the home-screen icons in `public/` |
| `node scripts/course-list.mjs <college> <term> <file>` | Make a college's course list, once a semester ([how](#course-lists)) |
| `node scripts/run-sql.mjs <ref> <file.sql>` | Run SQL via the Management API |
| `node scripts/run-sql.mjs <ref> supabase/analytics/phase0.sql` | The Phase 0 monetization numbers |

## Deleting an account

Removing an `auth.users` row needs privileges the browser's publishable key
never has, so "Delete my account" in Settings needs one of two things to exist
server-side. The client tries them in this order and stops at the first that
works:

1. **`public.delete_account()`** — `supabase/migrations/0005_delete_account.sql`.
   A `security definer` function that deletes `auth.users where id = auth.uid()`.
   It takes no arguments, so a caller can only ever delete themselves. Applying
   it needs nothing but SQL Editor access, which is why it goes first.
2. **The `delete-account` Edge Function** — the supported admin-API route, but
   deploying it needs a management access token.

Either way everything else goes by `ON DELETE CASCADE`: profile, classes,
friendships (both directions), extraction log, and the auth-side sessions and
identities.

Route 1 depends on the function's owner being able to delete from `auth.users`.
That is true for `postgres`, which is what the SQL Editor and `db push` run as,
but check before relying on it:

```sql
select has_table_privilege('postgres', 'auth.users', 'DELETE') as can_delete;
```

If that comes back `false`, deploy the Edge Function instead. When neither is
in place the button reports a generic failure and logs both underlying errors
to the browser console.

## Comparing

One screen, `src/features/compare/ComparePage.tsx`, behind two addresses:

- `/compare?with=alice,bob` holds up to `MAX_GROUP_FRIENDS` (5) friends plus
  you. The selection lives in the query string, so back steps through it and a
  group is shareable as a link. Usernames that are not accepted friends are
  dropped: their classes come back empty under RLS, which would make the group
  look freer than it is.
- `/compare/:username` is the same screen with one friend picked, kept because
  the links are out there.

Opened with nobody picked, it goes back to the last group (`lastGroup.ts`, in
localStorage, on this device only).

It answers in this order: who is free right now, which gaps the group shares on
the day you tapped, then everyone's day side by side. Anyone with no saved
schedule is called out by name, because "no classes" and "free all week" are the
same thing to `computeGroupFree` and only one of them is true.

The week strip draws each shared window as a whole pill
(`src/domain/freePills.ts`). It follows the clock except where that would make a
line or a clipped end: a short window grows to a dot, and past five windows the
two closest are drawn as one. The list under it has the exact times.

Compare shows the real week. Each friend follows their college's calendar; a
friend with no college counts as being at yours; a college without dates is off
only when every college with dates is. When the calendar changes the week, a line
says so and a switch shows the usual week. A friend's own term dates and break
switch are private and never used. The rules are in `src/domain/classDays.ts`.

## Spaces

A space is one group's shared place: members and roles, invite links, find a
time, a calendar, tasks, polls, links, files and notifications. Design:
`docs/superpowers/specs/2026-10-17-spaces-platform-design.md`.

- **Migrations 0016–0019** add it. Apply them in order, like the others.
- **Permissions live in Postgres.** Every write goes through RLS or an RPC
  that re-checks the caller's role; the UI only hides buttons.
- **`npm test` includes database tests.** `supabase/tests/db` runs every
  migration in PGlite (Postgres in WASM, no Docker) and tests the policies
  and RPCs as a signed-in student. Change a policy, run the suite.
- **Availability privacy** is per space: hidden, free/busy only (default), or
  full details. Other spaces only ever see you as busy.
- **Every member can share a space**, with a link of their own, unless an admin
  turned that off (migrations 0020 and 0037). `/join/:code` and
  `/invite/:username` open signed out (`RequireAuth guests`). What they show
  there is in privacy clause 7.3: change the two together.
- **There is one clock**, Montreal's (`TIME_ZONE` in `src/domain/zonedTime.ts`).
  No screen shows or asks for a time zone. The database still has the columns;
  migration 0034 set them all to it.
- **A plan does not need a space.** One without (migration 0033) is a
  `space_events` row with no `space_id`, made by `create_plan()` and shown under
  `/plans`. Only the people on it see it, only its organizer changes it, and it
  goes with the organizer's account. Tasks, polls and managers need a space.

### Files in spaces

"Resources" in a space takes links and files (migration 0031). They live in the private
`space-files` storage bucket, one folder per space, and open through links that
work for an hour. Only members can get one.

- **Run 0031 before the code goes live.** The page asks for its new columns.
- **Limits:** 10 MB a file, 50 MB a space, 100 MB a student, 800 MB in all. The
  free plan stops at 1 GB for the whole organization. The database checks them
  (`private.space_files_fit`); the types are also in `src/domain/spaceFiles.ts`.
- **Delete files through the app or the Storage page, never with SQL,** which
  leaves the file behind. Deleting a space or an account deletes its files first.
- **Nobody checks them for viruses.** The terms say so (6.6, 14.5).

### Public spaces

A space is private unless its owner makes it public (migration 0023). Public ones
are listed for every student under Spaces, Public, and joined with one tap.
`school` says which college one is for, as a label to filter by: anybody can join
either.

Sign-in is any Google account and nobody checks the college, so a public space
has to be safe with a stranger in it. Three things hold that up, and all three
are enforced in Postgres:

- **From outside** you see a name, a description, a head count and when they next
  meet. Never who is in it, and never where. Only `public_spaces()` can look.
- **Your schedule starts hidden** in one, class names can never be shown there,
  and making a space public hides everybody's again.
- **Whoever is removed stays out** (`space_bans`), by tap or by link, until an
  admin invites them.

**Reports** are in `space_reports`, and the official account gets a notice for
each. A public space that three different students report leaves the list by
itself until you look:

```sql
-- what is open
select created_at, space_name, reason, space_id from public.space_reports
where resolved_at is null order by created_at desc;

-- nothing wrong with it: back on the list
update public.space_reports set resolved_at = now() where space_id = '<space id>';

-- take it down for good. The report keeps its name and who owned it
delete from public.spaces where id = '<space id>';
```

## Term dates

`school_terms` and `school_days` (migration 0020) say when each college has
classes. Picking a college in the app is all a student does; outside those dates
their classes stop counting as busy in Find a time and in event warnings.

**Add each new term before it starts.** Without it, classes count as busy again
once the last term's `break_until` passes, which is the safe way to be wrong:

```sql
insert into public.school_terms (school, term, name, first_day, last_day, break_until)
values ('vanier', 'fall-2027', 'Fall 2027', '2027-08-23', '2027-12-09', null);
-- weekday 1-7 when classes run on another day's schedule, null when there are none
insert into public.school_days (school, day, reason, follows_weekday)
values ('vanier', '2027-10-11', 'Thanksgiving', null);
```

(Those dates are examples. Copy the real ones from the college's calendar.)

The schedule shows real dates. A day off is a lime block with the reason from
`school_days`, printed as written, so keep it short. A day with `follows_weekday`
says whose schedule it follows. During a break the page shows the break instead
of the timetable. A return date appears only once something later is in the
calendar, so add a term's days off along with the term.

## Course lists

Vanier and Dawson students can pick their classes from a list of every course
and section, and a screenshot is finished from the same list: the end of a name
that was cut off, a teacher, a room.

There is one file for each college and semester in
`src/features/courses/lists/`. It is fetched from this site and looked through on
the student's device, so nothing they type or pick goes anywhere before they
save. The app offers the list of the semester under way or the next one, by the
dates in `school_terms`. A college or semester without a file is fine: the page
says so, and the student types the class in.

**Once a semester, before registration opens:**

1. Add the semester to `school_terms` ("Term dates" above).
2. Get the new file of each college.
3. Look up a class you know in Vanier's file. The file does not say which
   semester it is for, and the last one looks just the same.
4. Convert them. A term is the year, then 1 for winter, 2 for summer or 3 for
   fall:

   ```bash
   node scripts/course-list.mjs vanier 20271 path/to/vanier.json
   node scripts/course-list.mjs dawson 20271 path/to/dawson.json
   ```

   A file with a day or an hour it cannot read is refused whole. Compare the
   counts it prints with last semester's.
5. Delete the lists of the semester that is over, and run
   `npx vitest run src/features/courses`, which checks every section.

## Push and email

Off until configured; the app then behaves as before. To switch push on, with
the migrations up to 0024 applied:

1. `npx supabase login`
2. `node scripts/turn-on-push.mjs`. It applies 0026, makes the keys, sets the
   secrets, deploys `deliver-notifications` and starts the every-minute job. The
   private key goes to Supabase only.
3. Commit `.env.production` (it holds only the public key) and push.

Running it again is safe. A friend request, an accepted request, invites, plans,
polls and tasks then reach phones within a minute.

Email needs a Resend account with a verified domain: add `RESEND_API_KEY` and
`EMAIL_FROM` to the secrets, and `VITE_EMAIL_NOTIFICATIONS=true` in Vercel. It is
only sent when no push got through.

iPhones allow push only from the home-screen app, on iOS 16.4 or later.

## Adding the app again on an iPhone

An iPhone reads the icon once, when the app is added, so a new icon there means
adding the app again. `src/lib/staySignedIn.ts` keeps that from signing anyone
out. It needs one set-up:

1. `npx supabase login`
2. `node scripts/turn-on-sign-in-codes.mjs`. It runs 0028 and deploys
   `continue-sign-in`.

Until then the new copy asks people to sign in, as before. Below iOS 17.2 it
always does.

## Sponsors

"Where to meet" (`src/features/sponsors/WhereToMeet.tsx`) suggests local
businesses that pay for the spot: under Find a time, under Compare when the day
has a shared gap, and on an event that is still ahead. With none live for the
campus it renders nothing. How to add, pause and report on one:
[SPONSORS.md](SPONSORS.md).

- **One card per category, drawn on every load** (`pickSponsors` in
  `src/domain/sponsors.ts`). Sponsors in the same category share that card. One
  with `priority` is drawn three times as often and comes first.
- **Every card says Sponsored,** and the privacy policy (3.7 and 5.4) says what
  is counted. Change what is stored or sent and those clauses change with it.
- **A sponsor gets totals, never names.** `sponsor_events` follows `app_events`
  below: students write their own rows and read none.
- **Logos come from us** (`sponsors_logo_hosted_by_us` in migration 0022). An
  image on the sponsor's server would give them every viewer's IP address.

## Phase 0 analytics

`app_events` (migration `0009`) plus `extraction_log`, which stopped growing when
screenshots stayed on the device, answer the
four questions in §6 of `docs/superpowers/specs/2026-08-17-monetization-design.md`.
Read them all at once with:

```bash
node scripts/run-sql.mjs <ref> supabase/analytics/phase0.sql
```

The load-bearing one is the distribution of **group compare sizes**. January's
paid tier is priced on what share of students would have hit a two-friend cap,
and you cannot measure demand for a wall that does not exist — so group compare
stays free to all five this term and the size is recorded instead.

Three things about the table are easy to undo by accident:

- **It stores counts, not relationships.** A row says "this student looked at a
  group of four" and never who the four were. Holding more would turn a
  counting table into a map of who hangs out with whom.
- **There is no `select` policy, deliberately.** Students cannot read the table
  at all; it is read through the Management API, which connects as `postgres`
  and bypasses RLS. The consequence is that the client must never chain
  `.select()` onto the insert — PostgREST would need SELECT to return the row,
  and every write would 401 silently. Both `src/lib/analytics.ts` and the
  migration header say so.
- **Logging never breaks the app.** Every call in `src/lib/analytics.ts` is
  fire-and-forget and swallows its errors, so the client runs fine before the
  migration is applied and when an ad blocker eats the request.

Group size is logged on a `GROUP_LOG_SETTLE_MS` debounce and only once the grid
has rendered. The selection lives in the query string and changes on every tap,
so eager logging would record 1, then 2, then 3 as a student assembles a group
of three — inflating precisely the small sizes the cap question turns on.

Term boundaries live in `src/domain/terms.ts` (winter Jan–May, summer Jun–Jul,
fall Aug–Dec) and are duplicated in `phase0.sql`, which cannot import them.
`terms.test.ts` pins the numbers so the two cannot drift unnoticed. Both sides
read Montreal local time, not UTC — a term ticks over at midnight where the
student is.

## The look

Dark is the default, and Settings has Light and Colour. Colour gives each page
its own colour and has four backgrounds. Every colour, size and corner radius is
named in `tailwind.config.js`, with the reason next to it, and what the colours
are in each theme is in `src/features/theme/themes.css`. The rules that are easy
to undo by accident:

- **Lime means "free" and nothing else.** Not badges, not decoration, and not
  buttons except in Light, where it is the main one, and on Compare in Colour. A student should be able to find free time without reading.
- **`bg-ink` is the button.** One per screen, the thing most people came to do:
  white in Dark, lime in Light, the page's own colour in Colour. Everything else is grey or plain text.
- **Pastels belong to things**: a class, a person, a space. `colorForClass()` in
  `src/domain/color.ts` hashes the name, so the same course is the same colour
  for every student, which is what makes a shared class obvious side by side.
- **Never build a class name by interpolation.** Tailwind only sees whole
  strings and drops the rest without a word.
- **Join class names with `cn` from `src/lib/cn.ts`,** not a bare `twMerge`: the
  custom sizes are registered there, and without that `text-title` disappears
  next to a text colour.

The shape is a capsule, because that is what a class looks like on the grid. The
logo is a week of them with one free slot, in lime. Students can swap it for two
others: see "App icon" below.

The font is Gabarito (Open Font License, `src/assets/fonts/OFL.txt`), served
from the app so nothing loads from Google.

## Profile photos

They live in the `avatars` storage bucket (migration 0025), one folder per
student id. Delete them through the app or the Storage page, never with SQL,
which leaves the file behind. To take down a bad picture: Storage, avatars, the
student's folder, delete the file; the app goes back to initials. Deleting a user
by hand leaves their folder, so delete that too.

## Schools

Students have to pick Vanier or Dawson to finish onboarding, and can change it
in Settings. The table lives in
`src/domain/schools.ts` and is the only place to touch when adding a college;
the id format check in migration `0006_school.sql` is duplicated there as
`SCHOOL_ID_PATTERN`, and `schools.test.ts` asserts they agree, so the picker can
never offer an id the database refuses. Term dates and days off are separate,
under "Term dates" above.

A college no longer tints the app. Its colour shows on a small chip
(`SchoolChip`) next to the student's name, with inline styles because it comes
from data. `schools.test.ts` holds every school to 4.5:1, so a new college with
a pretty but illegible hex fails the suite.

## Friend card banners

A friend card can have a banner: a slowly drifting gradient that fills the
whole card (`src/domain/banners.ts`, painted by `ProfileCard.tsx` and
`features/friends/card.css`). It is only a background. Every card is the same
size, whatever its owner picked.

Students pick a hue and the app picks the brightness. Yellow and blue need very
different HSL lightnesses to be equally bright, so `src/domain/hue.ts` searches
for the lightness that lands on a target relative luminance. Every stop of every
banner is held to 0.11 or less. The limit comes from the gold username, which
needs 4.5:1 while the colours move behind it. `banners.test.ts` checks the
presets and all 360 hues between the stops too. Text on a banner is a fixed
light colour set inline, so it does not follow the theme. A card without a
banner uses the theme's colours.

The column stores an id: `hue-0` to `hue-359`, or one of six older names
(`ember`, `forest`, `nebula`, `lagoon`, `dusk`, `gold`) that still work but are
not offered. An id the app does not know gives a plain card. The first and last
stop of a banner must match, or the loop shows a cut.

The banner slides with a transform, not `background-position`, so the text on
the card is not repainted on every frame. `prefers-reduced-motion` stops it.

`profiles.cosmetic` and `profiles.effect` (migrations 0007 and 0008) are left
from card colours and effects, which are gone. Nothing reads or writes them.

Every student can pick one, under Settings, Customization.

Banners do not show in friend search or pending requests, on purpose: those are
people you are not connected to yet.

## Onboarding intro

After the install step comes a four-beat sequence — text plus image, each
fading in, holding, and fading out — that plays itself and then moves on to the
username step (`src/features/auth/AboutIntro.tsx`).

It opens on a real group chat (`public/about/real-proof.jpg`): somebody asking
when everyone is free, answered with "if only there was a way to check free
time through our schedule". That beat is the reason the app exists, and it is
the one claim no student needs persuading of.

**There are no controls.** No next, no back, no skip, and tapping does
nothing; a hairline progress bar at the top is the only affordance. That is
deliberate, and it is why `slideshow.test.ts` asserts that `advance()` always
terminates and that the whole sequence stays under 12 seconds — with no escape
hatch, a beat that never ends is a student stuck on the first screen of the
app. Pace lives in `BEAT_TIMING` in `src/domain/slideshow.ts` — currently **5s
a beat, 20s end to end**.

That ceiling was 12s and was raised deliberately, because four beats at a
readable pace did not fit under it. The reason for the cap did not go away when
the number moved: with no controls on the screen, all 20s are time a student
cannot escape, and it is the first thing they see after installing. The
assertion in `slideshow.test.ts` is kept at the new figure so the next increase
has to be a decision rather than a drift.

The fix that would take the pressure off is **letting a tap advance the beat** —
still unskippable, but a fast reader moves on and a slow one lingers, which
turns the total into a ceiling rather than a sentence.

Each beat declares its own `width` and `height`. The illustrations are 4:3 and
the opening screenshot is portrait, and a browser derives `aspect-ratio` from
those attributes when CSS sets only a width — so a single hard-coded pair
would squash the photo into landscape.

It runs once per account by construction: onboarding only mounts when the
signed-in user has no `profiles` row, and finishing it creates one. No flag,
nothing to keep in sync.

`prefers-reduced-motion: reduce` swaps the keyframes for an opacity-only
crossfade at the same pace (see the bottom of `src/index.css`).

The closing beat is four real photos (`public/about/us-1.jpg` … `us-4.jpg`) in
a 2x2 grid, which is what makes "I got tired of asking" land as a claim rather
than a slogan. One portrait would have been a headshot; four together read as a
person with a life.

**The intro is first person singular.** One person built this, so beat 4 says
"I". A founder story that says "we" without a second founder is the kind of
small inflation students notice, and it costs that beat exactly the credibility
it exists to buy.

**The originals live in `assets-src/about/`, not in `public/`.** Two of the four
are crops to one person out of a photo of two, and re-cropping from an
already-downscaled 480px square produces a face with no chin — the full-
resolution source is the difference. `public/` is copied verbatim into `dist/`,
so leaving 4.8 MB of HEIC masters there would deploy them; `assets-src/` is
outside the build. Keep them.

They arrived as **HEIC**, which Chrome and Firefox cannot decode at all — an
iPhone export dropped into `public/` renders as a broken image on every browser
but Safari. They were converted with `pillow-heif`, EXIF orientation applied
before re-encoding (phone photos carry a rotation flag rather than rotated
pixels, and re-encoding without applying it bakes in the wrong way up), and
centre-cropped square so three different source shapes make an even grid.

Each is a **480px JPEG at ~35 KB, 144 KB for all four** — the same budget the
single photo they replaced used on its own. Onboarding runs on a phone, often
on cellular, and the beat is five seconds long; an image that has not arrived
by then is a blank square where the photos should be. 480px covers a 4x
device pixel ratio at the ~115px each cell renders at. Any photo added here
should get the same treatment.

## Legal pages

`/privacy` and `/terms` render **outside** `AuthProvider` (see `src/App.tsx`) —
a policy you cannot read until you have an account is not much of a policy.
Both are linked from Settings.

`OPERATOR_NAME`, `CONTACT_EMAIL` and `JURISDICTION` live in
`src/features/legal/LegalLayout.tsx`, and all three are filled in. Two things
about them are easy to undo by accident:

- Both jurisdiction call sites read "governed by the laws of `{JURISDICTION}`",
  so that string has to complete the sentence. Hence the long Canadian form
  rather than a bare "Quebec".
- `OPERATOR_NAME` is one person **on purpose.** It names who is accountable for
  the service and for the personal information it holds — not who gets credit.
  Adding a founder who does not operate anything would attach Law 25
  obligations to them. Credit belongs in About.

Bump `LAST_UPDATED_EN`, `LAST_UPDATED_FR` and `LEGAL_VERSION` together whenever
the wording of either document changes.

Everyone picks a language, reads both to the end and accepts them
(`src/features/legal/AcceptDocuments.tsx`): a new student first thing in
onboarding, and **every other account the next time it opens the app after
`LEGAL_VERSION` changed**. They see `WHAT_CHANGED` (`LegalLayout.tsx`) first, so
rewrite that, in both languages, with every new version. `policy_acceptances`
(migration 0032) keeps who accepted which version, in which language and when.
**0032 has to be on the live database before this code is**, or nobody new can
get past the first screen.

Two things are still outstanding before the app charges anyone, and neither is
a code change: designating a privacy officer under Quebec's Law 25, and French
availability under the Charter of the French Language.

## Phone first, not phone only

There is no width gate any more. `MobileOnly`, `DesktopNotice`,
`domain/viewport.ts` and `lib/useMediaQuery.ts` are gone, and every route
renders at every width.

The switch is Tailwind's default `lg` (1024px), and it changes layout only —
nothing is hidden or refused at any size:

- **Below `lg`**, `BottomNav` floats at the bottom with four words: Home,
  Schedule, Compare, Spaces. Calendar and Tasks are tiles on Home, and Friends,
  notifications and Settings sit in `TopBar`.
- **At `lg` and up**, `BottomNav` hides, `DesktopNav` puts all of it in a sticky
  top bar, and content is centred in `max-w-5xl`. A
  tab bar pinned to the bottom of a 1440px window reads as a mistake rather
  than a choice, and a schedule grid stretched edge to edge on a monitor is
  unreadable.

On Settings and the pages under it, both bars hold Home, My code, Instagram and
Buy me a coffee instead (`SettingsTabs.tsx`, `domain/settingsNav.ts`).

Pages keep their own `px-4`, so the phone layout is the base case and every
desktop rule is additive. That ordering is worth preserving: the reverse —
desktop styles as the default, overridden down — is how phone regressions get
shipped without anyone noticing.

Routes that are not nav destinations (compare, a friend's schedule) get a
`BackButton`. It prefers real history over its `to` prop: react-router stamps
`history.state.idx` on every in-app navigation, so `idx > 0` means the page was
genuinely reached by clicking through the app, and going back lands where the
student came from. A shared link opened cold has `idx === 0` and falls back to
`to`. This matters more than it looks — a home-screen PWA has no browser
chrome, so there is no back button but this one.

## Home-screen install

Onboarding runs **icon → install → intro → username**. The icon is asked first,
on phones only, because an iPhone keeps the one the app was added with; picking
another loads the page again, so the phone reads the right one. The "add to home screen"
instructions (`src/components/InstallInstructions.tsx`) come first so that
everything after them happens in the app the student is actually going to keep
using. The step is skipped for anyone already running from an icon, who starts
at the intro instead.

The reason install leads rather than merely preceding the username: on iPhone a
home-screen app gets its own storage container, separate from Safari's, so a
student who installs and switches over arrives **signed out**, unless sign-in
codes are on (above), and finishes onboarding in the installed app. When the intro ran first, that meant watching
the whole nine-second sequence in Safari and then watching it again in the app.
Leading with install means they see it once, in the right place. The step says
which of the two to expect.
Android shares storage with Chrome, so it does not happen there.

The iPhone steps depend on which Safari is reading them. Apple moved Share off
the bar in Safari 26 and to the other side of the address in 27, so
`safariVersion()` in `src/domain/platform.ts` picks the wording. Check it again
every September.

On Android, Chrome fires `beforeinstallprompt` when the page qualifies as
installable. `src/lib/installPrompt.ts` catches that event at startup — before
onboarding mounts, since it only fires once — and onboarding turns it into a
one-tap install button. Qualifying needs all of `public/manifest.webmanifest`,
the PNG icons, and HTTPS. iPhones have no such event, and take the icon from
`apple-touch-icon` in `index.html` rather than from the manifest.

## App icon

Three drawings: One free slot is the default, Peek and u free? are picked in
sign-up or Settings. The list is `src/domain/appIcons.ts`. Each drawing is one SVG in
`public/` and nothing else, so a change is: edit the SVG, run `npm run icons`
(it redraws every PNG with `node:zlib`, no image library), commit both.

The choice stays on the device and changes the logo and the browser tab at once
(`src/lib/appIcon.ts`). It cannot change an icon that is already on a home
screen: a phone copies it when the app is added, and an iPhone never looks
again. So Settings links to `/icon/<id>`, which points the page at the picked
icon and walks through adding the app again. That page is public because an
iPhone opens it in Safari, where nobody is signed in. The new copy starts at
`/?icon=<id>`, which is how it knows its own logo with empty storage.

To add a fourth: draw `public/icons/<id>.svg`, copy a `.webmanifest` beside it,
add a line to `scripts/generate-icons.mjs` and one to the list. `appIcons.test.ts`
fails if a file is missing or the wrong size.

## Docs

- Design: `docs/superpowers/specs/2026-08-16-schedule-matcher-design.md`
- Plan: `docs/superpowers/plans/2026-08-16-schedule-matcher.md`
