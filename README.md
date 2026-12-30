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

# Vision keys. A comma-separated pool, tried in turn, advancing only on a 429.
# One key per Google Cloud PROJECT — see "Gemini keys" below. Several keys from
# the same project share one quota and buy you nothing.
npx supabase secrets set --project-ref <ref> GEMINI_API_KEYS=projA,projB,projC,projD
npx supabase functions deploy extract-schedule --project-ref <ref>

# Account deletion, route 2 of 2 (optional if migration 0005 is applied —
# see "Deleting an account" below). Uses the supported admin API.
npx supabase functions deploy delete-account --project-ref <ref>

# Prove a non-friend cannot read another student's schedule. Run this after
# ANY change to a policy or to are_friends.
node scripts/run-sql.mjs <ref> supabase/tests/rls_check.sql
```

`scripts/run-sql.mjs` goes through the Management API, so it needs only the
access token — no database password and no local `psql`.

### Gemini keys

`GEMINI_API_KEYS` is a comma-separated pool. `extractScheduleWithKeys` in
`supabase/functions/extract-schedule/gemini.ts` tries each key in turn and
advances **only** on a 429 — any other error throws immediately. So key 1
serves every request until it hits a cap, and the rest are pure standby.

**One key per Google Cloud project.** Free-tier limits are enforced per
*project*, not per key: every key minted inside one project draws on the same
RPM/RPD bucket. Three keys from one project are not three buckets. When key 1
is capped, keys 2 and 3 are already capped, the loop burns through all of them
in milliseconds and throws `PROVIDER_RATE_LIMITED` anyway. That was the
original configuration here and it provided no redundancy whatsoever — the
fallback chain was decorative. Extra keys inside a project are wasted slots.

**Validate every key individually before a term starts.** The chain only ever
reaches keys 2+ during a 429, which is precisely the moment you cannot afford
to find a dead one:

```bash
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "x-goog-api-key: <key>" \
  https://generativelanguage.googleapis.com/v1beta/models
```

`200` is good; `400` or `403` means that key is dead and the app has no way to
tell you. Drop the `-o /dev/null` and the same endpoint returns the model list
— worth diffing against `MODELS` in `gemini.ts`, since a key whose project
cannot see `gemini-3-flash-preview` is a standby that will not behave like the
primary.

Check the secret string itself too: N keys means N−1 commas and no spaces. A
missing comma fuses two keys into one invalid string, and because key 1 does
all the work, a fused key 1 takes extraction down for everybody at once.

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

## Spaces

A space is one group's shared place: members and roles, invite links, find a
time, a calendar, tasks, polls, saved links and notifications. Design:
`docs/superpowers/specs/2026-10-17-spaces-platform-design.md`.

- **Migrations 0016–0019** add it. Apply them in order, like the others.
- **Permissions live in Postgres.** Every write goes through RLS or an RPC
  that re-checks the caller's role; the UI only hides buttons.
- **`npm test` includes database tests.** `supabase/tests/db` runs every
  migration in PGlite (Postgres in WASM, no Docker) and tests the policies
  and RPCs as a signed-in student. Change a policy, run the suite.
- **Availability privacy** is per space: hidden, free/busy only (default), or
  full details. Other spaces only ever see you as busy.
- **Members can invite by default** in spaces created after migration 0020.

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

## Push and email

Off until configured; the app then behaves as before. To switch push on:

1. Apply migration 0021.
2. `npx web-push generate-vapid-keys`
3. Set the function's secrets and deploy it. `CRON_SECRET` is any long random string:

   ```bash
   npx supabase secrets set --project-ref <ref> CRON_SECRET=... VAPID_PUBLIC_KEY=... \
     VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:schedulematcher.info@gmail.com \
     APP_URL=https://www.schedulematcher.app
   npx supabase functions deploy deliver-notifications --no-verify-jwt --project-ref <ref>
   ```
4. Fill in and run `supabase/setup/notifications_cron.sql` in the SQL Editor.
5. In Vercel, set `VITE_VAPID_PUBLIC_KEY` to the same public key and redeploy.

Email needs a Resend account with a verified domain: add `RESEND_API_KEY` and
`EMAIL_FROM` to the secrets, and `VITE_EMAIL_NOTIFICATIONS=true` in Vercel. It is
only sent when no push got through.

iPhones allow push only from the home-screen app, on iOS 16.4 or later.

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

`app_events` (migration `0009`) plus the existing `extraction_log` answer the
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

One dark theme. Every colour, size and corner radius is named in
`tailwind.config.js`, with the reason next to it. The rules that are easy to
undo by accident:

- **Lime means "free" and nothing else.** Not buttons, not badges, not
  decoration. A student should be able to find free time without reading.
- **White is the button.** One white pill per screen, the thing most people came
  to do. Everything else is grey or plain text.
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

## Schools

Students pick Vanier or Dawson in onboarding or Settings. The table lives in
`src/domain/schools.ts` and is the only place to touch when adding a college;
the id format check in migration `0006_school.sql` is duplicated there as
`SCHOOL_ID_PATTERN`, and `schools.test.ts` asserts they agree, so the picker can
never offer an id the database refuses. Term dates and days off are separate,
under "Term dates" above.

A college no longer tints the app. Its colour shows on a small chip
(`SchoolChip`) next to the student's name, with inline styles because it comes
from data. `schools.test.ts` holds every school to 4.5:1, so a new college with
a pretty but illegible hex fails the suite.

## Profile cosmetics

Students pick a card colour in Settings and it paints **their** card on their
friends' Friends page, which is plain dark grey otherwise. The presets live in
`src/domain/cosmetics.ts`, the only place to touch when adding one; the id
format check in migration `0007_cosmetic.sql` is duplicated there as
`COSMETIC_ID_PATTERN`, and `cosmetics.test.ts` asserts they agree, exactly as
schools do.

Students pick **any hue**, and the app picks the lightness. §5.1 of the
monetization design rules out a free colour input on the grounds that
"somebody will pick white-on-white" — correct about a hex field, wrong about
colour choice in general. The part students want to control is the hue, and hue
has no bearing on contrast, so `src/domain/hue.ts` bisects HSL lightness until
the colour lands on a target *relative luminance*. Every one of the 360 hues
therefore clears its bar by construction; an illegible card is unreachable
rather than merely discouraged.

That distinction matters because yellow and blue need very different
lightnesses to be equally bright. Asking for a luminance instead of a lightness
is the whole mechanism, and it is why `hue.test.ts` walks all 360 hues at five
targets. Its tolerance is 8-bit quantisation (~0.008 near the top of the range),
not slack — nothing can land closer, and every contrast bar in the suite is
measured on the quantised colour.

The hand-picked tables in `cosmetics.ts`, `banners.ts` and `effects.ts` survive
as named starting points and for back-compat with ids already in the database.

**No migration was needed for any of this.** A hue id (`hue-210`, `rain-210`)
already satisfies the `^[a-z0-9-]{2,32}$` check constraint. That constraint also
admits `hue-360`, `hue-007` and `hue--1`, so `parseHueId` is strict and returns
null for all of them — a hand-edited or stale row degrades to no cosmetic
instead of rendering an arbitrary colour.

Applied with **inline styles** in `ProfileCard.tsx`, because class names are
never built by interpolation. A friend with no cosmetic, or one storing a
preset since retired, renders the plain card.

Backgrounds are all deliberately **light**. A friend card carries a `SchoolChip`
too — dark `accentStrong` text on a light `accentSoft` tint — and the two tints
sit within a shade of each other, so on a themed card the chip's pill
effectively disappears and the card itself ends up carrying the chip's text.
`cosmetics.test.ts` states that as the rule: every school's `accentStrong` must
clear 4.5:1 against every cosmetic background, which floors background
luminance around 0.61. A pretty-but-dark preset fails the suite.

Not shown in friend search or pending requests, on purpose — those are lists of
people you have not connected to yet, and the school chip is already scoped the
same way. The data is there via `PROFILE_COLUMNS` if that call is reversed.

### Banners and effects

Two more slots, added by migration `0008_banner_effect.sql`: a `banner` (an
animated gradient strip, `src/domain/banners.ts`) and an `effect` (animated
marks below it, `src/domain/effects.ts`). All three slots are independent and
may be null in any combination; the two do not co-ordinate, so a green effect
under a red strip is allowed.

An effect is **shape and hue in one column** — `rain-210`. Both halves are one
choice: a shape with no colour does not render, and a colour with no shape is
not an effect, so splitting them across two nullable columns would leave three
meaningless combinations out of four. The shape name doubles as the id prefix,
which is what keeps the format inside the existing check constraint.

Changing one half preserves the other, so picking a colour does not silently
reset the shape a student just chose. The colour wheel only appears in Settings
once a shape is set.

The named presets ship one colour per shape, asserted in `effects.test.ts`: two
near-identical presets are not two products, they are one product and a support
question.

Both bands are fixed-height boxes in **normal flow**, never overlays, and they
clip their own contents. That single fact is why nothing in `effects.ts` needs
a contrast rule against the card's text — a mark cannot reach the username, so
there is no pairing to measure — and it is what stops an effect spilling onto
the friend in the row below. The slot previously held a dripping-slime effect
that drew `#2B9540` green behind `#6B5320` brown at **2.4:1**; it stayed legible
only because the band could not reach the text. Make the band absolute and that
protection is gone.

Effect colours are held to **3:1** against white and every cosmetic background,
not 4.5:1 — the WCAG bar for a non-text graphic (1.4.11), since the marks are
decoration and carry no information. The test exists to catch a preset that is
simply invisible on the card it lands on.

The travelling keyframes (`effect-rain`, `effect-bubble` in `src/index.css`)
are tuned to reach opacity 0 exactly at `EFFECT_BAND_PX`. Change the band
height without retuning them and marks get sliced in half at full opacity
instead of fading out. Sparkles never travel, so they are exempt.

`prefers-reduced-motion: reduce` stops all of it. The travelling marks are
hidden rather than frozen — a rain streak parked halfway down the band reads as
a rendering artefact, where a still sparkle reads as a star, so sparkles hold
their bright pose instead.

While cosmetics are in private beta the pickers are limited to the accounts in
`src/domain/beta.ts`. **That hides the UI and nothing more** — `profiles_update`
still permits the write from any account. Rendering is deliberately ungated: an
effect only has value because other people see it.

**`profiles.cosmetic` is client-writable.** `profiles_update` lets a student set
any column on their own row, which is what makes cosmetics free to everyone
today. When they move behind the paid Pass this column has to be locked —
revoke column-level update on `profiles(cosmetic)` from `authenticated`, and
write it through a trigger or a security-definer setter that checks the Pass.
Nothing in the app performs an entitlement check.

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

Bump `LAST_UPDATED` whenever the wording of either document changes.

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

Onboarding runs **install → intro → username**. The "add to home screen"
instructions (`src/components/InstallInstructions.tsx`) come first so that
everything after them happens in the app the student is actually going to keep
using. The step is skipped for anyone already running from an icon, who starts
at the intro instead.

The reason install leads rather than merely preceding the username: on iPhone a
home-screen app gets its own storage container, separate from Safari's, so a
student who installs and switches over arrives **signed out** and finishes
onboarding in the installed app. When the intro ran first, that meant watching
the whole nine-second sequence in Safari and then watching it again in the app.
Leading with install means they see it once, in the right place. The step says
the sign-in is coming in as many words rather than letting it read as a bug.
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
Settings. The list is `src/domain/appIcons.ts`. Each drawing is one SVG in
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
