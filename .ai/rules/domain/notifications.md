# Notifications

Notifications are catalog-driven so every type gets defaults, admin controls and user preferences
the same way. v1 had 25 types; v2 rebuilds the catalog around the sheet rather than copying it.

## How it works now (built)
- **Home is the inbox** (user decision: what someone needs to know first, then what might
  interest them). Order: Requests (`needs_you` in the API), Notifications, Next jam, Parts you could play.
- **Requests** (`needs_you`) are worked out live from the sheet (`App\Support\Home::needsYou`): swap asks for
  your part and asks to play, on sets not yet played. Nothing is stored for it, so an answered or
  withdrawn ask simply isn't there. The Home tab shows the count. Answered on Home with the
  sheet's words and Undo; an answered line stays, in words, until you leave Home.
- Every notice stores who did it (`actor_id`; for grouped sign-ups each sign-up's `person_id`, the
  latest shown), for their face on Home's timeline (`Notice::actorId`, `NoticeResource::who`).
  Seen notices (`read_at`) show under "Earlier"; the latest `read_at` is "your last visit".
- **Notices** (`notices` table, `App\Models\Notice`, `App\Enums\NoticeType`) are the news that
  needs no answer, shown under "Notifications" until "Clear" (`POST home/seen`). Words
  are written from the stored data when shown, so grouped notices can grow.
- Send only through `App\Support\Notices`, from the **action** that caused it, never a
  controller or the SPA. It never tells the actor, guests or former members. Every notice has a
  `key` naming what it's about; an Undo calls `retract(key)` to take back an unseen notice, and a
  name put on and straight off again (`retractRecent`, 10 minutes) is a slip, not news. Nothing
  about a finished jam (`jam_id` in the data) is sent: changes then are admins putting the record
  straight.
- Sign-ups on your set within 30 minutes join one unseen notice ("Jo, Ana and 2 others signed up
  on Priya's set"). Runners = owner and helpers.
- Moving a set straight to another jam (user decision 2027-01-02, `MoveSetToJam::move`) tells its
  owner through `setChanged` ("moved this set from Friday jam to Tuesday jam"), the other jam's host
  ("Sam moved Heavy hour from Friday jam to your jam Tuesday jam", `set.moved-here`, Jams) and
  everyone on a part ("…, where you’re on bass on Paranoid", `set.moved-jam`, Your parts). Moving
  it straight back (Undo) takes all three back.
- Handing a set over (agreed 2026-12-23) tells the new owner ("Sam handed Soul corner to you",
  `set.handed-over`, in the sets group); when the host or an admin does it, the old owner is told
  through `setChanged` ("handed this set to Jo"). Undo takes both back.
- The jam's host or an admin changing someone else's set (agreed 2026-12-21) tells its owner in one
  unseen notice per editor, grouped for 30 minutes ("Sam (admin) changed Pop set: added Valerie, put
  Jo on drums and 1 more"). Actions call `Notices::setChanged` for every change and it does nothing
  unless the actor `overrides` the set. A change that reverses one still in the notice (Undo, or
  taking straight back off) removes it instead, and the notice goes with its last change.
  The same change twice in one notice shows once ("reordered the songs", "rewrote the
  description"); undoing a reorder sends `undo` so it comes off (agreed 2026-12-21).
- New jams go only to **active members**: joined, said Going to, or played at a jam in the last
  six months (user decision). Moved or cancelled jams go to everyone going or on a part.
- New sets: when a set's **first song** goes on, everyone active is told except anyone marked
  not going to that jam and whoever runs the set (user decision). Songs and other sets added to
  the same jam within 30 minutes join the unseen notice ("2 new sets at Friday jam: Pop set and
  Metal set"); rubbing a set out takes it back out (`Notices::setsAdded`, `setGone`).
- Four groups (`App\Enums\NoticeGroup`, `NoticeType::group()`), user decision to keep it short:
  **Asks for you** (needs an answer), **Your parts** (anything that changes what you play, incl.
  answers to your swap asks, being made a helper, and an admin putting parts written in as a guest
  name under yours), **Sets** (renamed from "Your sets", 2026-12-26; sets you run: sign-ups,
  answers to asks you sent, swaps, a removed member's parts freed: "Sam left Backstage, so bass on
  Valerie is free"; and sets looking for a part you play), **Jams** (new jams and sets, moves, cancellations). You ›
  Notifications (`/you/notifications`) has an On/Off phone switch per group, stored in
  `users.notification_settings`; every group is on until turned off.
- **Phone notifications** (approved dependency: laravel-notification-channels/webpush) go out as
  `App\Notifications\PhoneNotice` through the **queue** (needs a queue worker on Laravel Cloud,
  and `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` set; `php artisan webpush:vapid` makes a pair).
  `Notices::tell` sends one for every notice whose group the person has on and who has a phone
  signed up. Asks (`Notices::asked`, from AskToSwap::ask and ChooseWhoPlays::ask) wait a minute
  and are only sent if the ask still stands (`shouldSend`). Every other phone notice
  (`PhoneNotice::forNotice`) waits until the app's Undo has gone (`UNDO_DELAY_SECONDS`), is only sent
  if its notice still stands, and is worded with the names things have by then, so an Undo or a quick
  rename never reaches a phone (agreed 2026-12-21). Home shows notices with the jam's and set's
  current names too (`Notice::withCurrentNames`; one that's gone keeps its old name). Tapping one opens the set's own page (`/sets/{id}`) for news about one set, scheduled or planned (agreed 2026-12-23), or the jam for a deleted set or news about several, else the song or Home (`Notice::url`, `linkedSetId`; the phone link is the same). An old `/jams/{id}#set-{id}` link opens that set's page.
- **A set going on stage** (user decision 2027-01-01, mock-up https://claude.ai/artifact/VhHqXHhfLoe8m3mDtpr7gZ,
  `Notices::onStage`, from `RunTheNight::startSet` and `putOnNow`): members aren't told the running
  order, so this is when they hear. Everyone on a part still to play: "Priya's set is on stage" /
  "You're on bass for Valerie · Friday jam" (", then 2 more songs" when they're on more); whoever runs
  it and its collaborators: "Your set is on stage" / "Priya's set · 2 songs · Friday jam". Phone only
  (no Home notice: it's only news for a moment), in Your parts, opening the jam, never to whoever
  pressed it. It waits past the Undo and goes only if the set is still on stage (`PhoneNotice::$onStage`).
- `public/sw.js` shows notifications and opens pages, and keeps the app's code (`/build/assets/`, see the offline rules); it caches no pages or API answers. `public/manifest.webmanifest`
  and `public/icons/` let iPhones add Backstage to the Home Screen, which iOS requires before push.
  Logging out signs that phone off. A phone belongs to one account at a time.
- Tests: `Notification::fake()`; never send real pushes.
- **Next:** email (one digest for asks still waiting after an hour) once Laravel Cloud email is
  set up, as an Email column on the same page.

## Adding a type
1. Check an existing type doesn't already cover it. Prefer reuse.
2. Ask the feature-fit question for it: would someone at a jam want to be told this? Internal
   noise does not get a type.
3. Add a case to `NoticeType` with its group and words, and send it from the action through
   `Notices` with a key an Undo can retract.
4. Never notify a person about something they just did themselves (`Notices` enforces it). This
   holds for every notice, swaps and back-office changes included (agreed 2026-12-20).
5. If it should appear live, it also goes out on the person's private channel
   (`api/concurrency-realtime-offline.md`).

## Copy
Notification text uses sheet words (`frontend/copy-and-language.md`): "Sam asked to swap your
bass on Superstition", not "Slot transfer proposal received".

## Tests
Cover the catalog entry, default preferences, the send path from the action, and suppression when
the actor is the recipient.
- **Looking for performers** (agreed 2026-12-26, mock-up https://claude.ai/artifact/3o43wg2BSa7UwG8HRHc8oU):
  when a planned set starts looking, active members whose What you play matches one of its open
  (free, not asked) parts and who aren't on it get "Sofie's set Alter Bridge is looking for drums:
  Blackbird and Rise Today", naming only their parts; on a phone the title is "Alter Bridge is
  looking for drums" (`NoticeType::phoneTitle`). Once per set per person ever (any notice with the
  key, seen or not). Stopping within the Undo time takes unseen ones back (`Notices::stoppedLooking`);
  nothing is sent on stopping, a part filling or going on a jam. Group: Sets.
