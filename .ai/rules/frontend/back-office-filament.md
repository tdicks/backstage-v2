# Back office (Filament) vs the app

Decided by the user 2026-12-19. Filament 5 (Livewire 4) runs the back office at `/admin`
(`App\Providers\Filament\AdminPanelProvider`); the React app is everything else.

## Where a feature goes
- **Back office, in Filament:** admin work done away from a jam, and anything about the app itself.
  For example: members (roles, the invite switch, locked-out accounts), merging duplicate parts or
  songs, part clashes, matching written-in guest names to members, app settings, test email and
  test phone notifications, announcements.
- **The app:** anything done at or around a jam, on a phone: jams, venues, sets, the sheet, and
  members' own things (You).
- **Both, when it's quick and in context:** a small admin action that belongs where you're already
  looking can also sit in the app, e.g. marking a song as a standard from the songbook. The same
  action (`app/Actions/**`) backs both; never two versions of the rule.
- Unsure? If it would only ever be done at a desk, it's back office.
- **Every back office change goes through an action** in `app/Actions/**` (agreed 2026-12-28): never
  `$record->update()`, `forceFill()->save()` or `sync()` in a Filament closure, so the back office
  and the app keep the same rules. Wrap the call in `Refusal::show($action, fn () => …)`: an action's
  `ValidationException` shows as a danger message and the form stays open. Backstage always keeps
  one admin (`MemberPermissions`). The gaps still to close are in the tracker, "Back office 2–6".
- Members (2026-12-28): Edit details goes through `UpdateMember`, the same action as You (an admin's
  email fix sends a confirm link to the new address). Hide from lists (`HideMember`, `people.hidden_at`)
  is for test accounts: everyone but admins stops seeing them in People, going and playing lists
  (counts too), name pickers and Search everything; they still show on any sheet they're on. Any new
  list of people must use `Person::seenBy($viewer)` or `isHiddenFrom($viewer)`. Admins see "hidden from
  lists" on the account's card and People row.
- Bring back (2026-12-29, `BringBackMember`): a removed member returns under the name and email the
  admin enters (counted as confirmed, so only an address known to be theirs), with their past sets
  and jams; their old details, bio, photo, parts and freed upcoming parts stay gone. A link to
  choose a password goes to the email.
- Same person as… (2026-12-29, `MergeMembers`): someone with two accounts keeps one. `MovePersonHistory`
  moves everything (slots, sets they run, jams they host, going, notices, suggestions, what they play,
  who added or asked for what), then `RemoveMember` closes the other account. The kept account keeps
  its own name, email, password and permissions. Any new column pointing at a person must be added
  to `MovePersonHistory`.
- Sets (2026-12-29, `SetResource`): every set, tabs Scheduled / Planned / Past / Deleted, including
  planned sets the admin isn't on. Edit (UpdateSet, plus `RunTheNight::aim`), Collaborators (`Helpers`),
  Move to a jam (`MoveSetToJam`, take off then put on), Delete / Bring back (`RubOutSet`), all with
  `correcting: true`, so the `correct` rule (any admin) applies instead of the app's.
- A set's page (`ViewSet`) lists its songs, so planned sets' songs can be reached. Its view check
  is the admin-only `correct` rule, not the app's `view` rule, which keeps planned sets private.
  The song menu is shared (`Sets\SongActions::menu()`) between that page and a jam's Songs tab:
  Who plays, parts, Move up / Move down, the note, Played / Not played (sets on a jam only),
  Delete / Bring back. Add new song actions there, not to one table.
- Move to another set (`MoveSongToSet`, 2026-12-29) is back office only: the app has no way to
  do it. The song goes to the end of the other set with its parts, names and note; the owners of
  both sets are told, planned sets included.
- Jams › New jam (2026-12-29) goes through `AddJam`, so members are told as in the app; a Host
  picked there is set with `UpdateJam` straight after. It opens the new jam's page.
- A jam's Sets tab is in running order. Move earlier / Move later go through
  `RunTheNight::arrange(correcting: true)`, which checks the admin-only `update` rule instead of
  the app's "on the day" rule.
- A jam's Who was there tab: Set someone's answer and Change answer answer "Are you going?" for a
  member through `SetAttendance` with `for:` (admins only, via the jam's `update` rule). Guests
  have no answer to change; they're checked in or not.
- Songbook › New song goes through `AddToSongbook` and refuses a song that's already there (the
  same once normalised) instead of quietly reusing it. Delete (`DeleteSong`) is only for a song
  that has never been on a set, deleted ones included; otherwise the answer is "Same song as…".
- Songs: Mark as a standard and Not a standard (`MarkStandard`) tell nobody. There's no queue of
  suggested standards (removed 2026-12-29).
- Jams › Asks for a part (`SwapAsk`) and Asks to play (`SlotAsk`) list only asks still waiting
  for an answer on sets still to play. Cancel goes through `AskToSwap::cancel` (as if the asker
  stopped asking; nobody is told) and `ChooseWhoPlays::withdraw(correcting: true)` (whoever runs the
  set is told). Filament title-cases page titles from labels: set `$title` in sentence case.
- People › Notices is read-only: who was told what, in the words they saw (`NoticeType::text`),
  and whether they cleared it. Notices are only ever sent by `App\Support\Notices`.

## Settled so far (2026-12-19)
- There's a laptop at jams for back-office work, so Filament can take on more over time.
- Build order: Members, Parts, Guest names, Songs, Jams and Venues (done), then Dashboard and Checks.
- Jams (2026-12-20): tabs All / Upcoming / Finished / Deleted. Edit goes through `UpdateJam`; state
  actions are Open again (to in session or upcoming, optionally taking names again), Finish, Back to
  upcoming, Delete and Bring back (`RestoreJam`, which also brings back the sets deleted with it).
  Relation managers: Who was there (check in/out, write in a guest), Sets (new set for anyone,
  edit name / who runs it / taking names, add a song, rub out, bring back) and Songs (add a song,
  Who plays, add or take off a part, rub out, bring back), so admins needn't flip to the app.
- The back office is where admins correct and override the sheet on purpose; in the app they follow
  the same rules as everyone (agreed 2026-12-20). The sheet's actions take `correcting: true` and
  authorize `SetPolicy::correct` (admins, any time). Part rules are a note there, not a block: Who
  plays warns "Jo is on vocals for this song, which clashes with drums. Saving keeps them on both."
  (`SheetPickers::clashNote`, `ChooseWhoPlays::correct`).
- Venues: new, edit, merge ("Same venue as…" and bulk "Merge into one", `MergeVenues` moves every
  jam, deleted ones too) and delete only when no jam uses it (`DeleteVenue`).
- Displays (2026-12-26, mock-up https://claude.ai/artifact/KHMYqMqL2wbwpBdNf1a4vH): screens by the
  stage, each opened at `/display/{code}` without signing in (a laptop for now; pairing a TV with a
  short code later). A display has a name, venues (a venue belongs to one display) and "Any jam
  without its own" (only one). A new jam takes its venue's display, else that one, else none
  (`Display::forNewJam` in `AddJam`); admins change it in the jam's cog (Live display) and that
  sticks. "Reset the address" makes a new code. One logo for every display, at the top of
  Displays (`DisplayLogo`, served without sign-in from `/api/v1/display-logo` with a no-scripts
  policy, as SVGs are allowed). Anyone with an address sees the sets and names: fine,
  agreed 2026-12-26.
- The display page (`/display/$code`, `features/display`) reads `GET /api/v1/screens/{code}`
  without signing in and checks every 10 seconds; a reset code answers 404 ("This display has
  moved"). It's a fixed 1280×720 canvas scaled to the screen, with its own large sizes (inline
  styles, outside the app's six text styles). States: the logo (or "Backstage") on other days;
  on the jam's day the sets still to come ("Sets tonight", sheet order, no places) with who's on
  each set, open parts and a QR
  code to the jam; "Thanks for playing" once it's finished, until midnight.
- While the jam is live the display shows the song on now with who's on each part (or a free jam by its name under "Free jam",
  or "Between sets · Next set soon" with "X done" until the host presses Start), the sets still to
  come, and "Can you jump on?". The screen never says which set is next or numbers the sets: the
  order is the host's and can change until they start a set (user decision 2027-01-01), so Can
  you jump on? tags only "this set". Can you jump on? lists
  songs after the one on now missing one or two parts, singles first, up to four, parts and songs
  only (no names). Someone who said they're not coming counts as missing; someone not checked in
  yet doesn't. Only sets taking names count.
- The display shows the laptop's own time top right on jam screens (not the resting logo), and
  moves only when something changes (`features/display/motion.tsx`, `.display-in/out` in app.css):
  the band's words lift away and the new rise in, rows that go collapse so the rest slide up, new
  rows rise in. Nothing loops; the on-air dot stays still; reduced motion simply swaps.
- Venues have an optional "Last orders" time (back office only). The screen data gives it as a
  moment (the next morning when it's earlier than the jam's start); from 15 minutes before, the
  display counts down by the laptop's clock in an amber strip along the bottom, then shows a quiet
  "Bar closed" strip until the jam finishes.
- Display layout (fixed 2026-12-26 after a long title and a five-part crew broke it): the canvas is
  at least 1280×720 and stretches to fill the window (no side bars). The band stacks label, title
  (one line, smaller as it gets longer, a trailing "(…)"/"[…]" muted), artist, then the crew on its
  own line. Lists use `Fit`, which shows only whole rows that fit and "+ N more sets"; never fixed
  row counts.
- Import from v1 (2026-12-21) is a back office page under App: upload, check, review near
  matches, import; the file is deleted afterwards (`domain/data-import.md`).
- Announcements (v1's app notices) are kept; how they work is still to be discussed.
- Attachments are on the back burner; band templates are dropped. Default parts for new songs are
  set in Parts.

## Building in Filament
- Admins only, with a confirmed email (`User::canAccessPanel`); policies still apply to each
  resource. Filament has its own log-in at `/admin/login`.
- Changes go through the existing actions, not raw model saves, so notices, versions and rules
  hold. Use Filament's table, filters and bulk actions; don't build custom React screens for these.
- Strict models stay on: eager load what a table shows (`modifyQueryUsing`, `->with()`), and use
  `withCount` for counts.
- Nothing about members goes to outside services: avatars are initials drawn locally
  (`App\Filament\AvatarProviders\InitialsAvatar`).
- The SPA catch-all route in `routes/web.php` leaves `admin/`, `filament/` and `livewire*` alone.
  Filament's assets are published by `filament:upgrade` on `composer install` (git-ignored).
- Copy can be plain admin language; the steel desk look and the no-modals rule are for the app.
  Filament's modals and confirmations are fine in the back office.
- Every table gets a phone layout: name (with one line under it) and status always, secondary
  columns `->visibleFrom('md')` or `'lg'`, row actions in one `ActionGroup` menu. Good enough for a
  quick fix on a phone; if a phone fix is needed often at jams, it belongs in the app.
- A custom page that has a table (`HasTable`) gets its action modals rendered only by that table.
  If the table can be hidden, give the page its own view that renders `<x-filament-actions::modals />`
  after the content (see `ImportFromV1`), or its buttons silently do nothing.
- Test each resource with Pest (Livewire's `livewire()` helper or HTTP), plus a browser test for
  anything with a multi-step flow.
