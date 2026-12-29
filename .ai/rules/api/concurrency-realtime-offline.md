# Concurrency, Realtime and Poor Signal

Everyone sees the same sheet, often on weak pub signal. These rules make that work.

## Optimistic concurrency
- Mutable shared models carry an integer `version`, incremented on every write.
- Writes send the `version` the client last saw. A stale version returns **409** with the current
  resource. The UI shows the current state and, for a slot, who got there first.
- Taking a free slot is decided by the database (a conditional update or unique constraint), not
  by a read-then-write in PHP, so two simultaneous taps can't both win.
- `StaleVersion` is an expected answer, not a fault, so it isn't logged (`ShouldntReport`).
- Quick taps (2026-12-21): note changes on one sheet (sign up, take off, who plays) share one
  mutation `scope` (`slotWritesScope`), so they take turns and each sends the version the last one
  left. Each stays pending until the sheet has refetched, and while one is pending the notes on
  that song ignore taps (`isSavingSlot`, `SetSongRow` `isSaving`). The next tap is then judged on
  the server's answer, so a clashing part offers Swap instead of failing.

## Realtime (live updates, built 2026-12-21)
- Laravel Reverb. One presence channel per jam, `jam.{id}`, authorized in `routes/channels.php` for
  anyone who can view the jam; member info is `{id: user id, name}`. Broadcast auth is
  `/api/broadcasting/auth` (Sanctum session).
- `BroadcastSheetChanges` middleware (api group): after a successful write, it works out the jams
  from the route's bound models (`SheetJams`, before and after the request) and broadcasts
  `SheetChanged` (`sheet.changed`, `{jam_id, by: {id, name}}`) once per jam, `toOthers()`, after
  the response. A broadcast failure is reported, never fails the request. Writes that bypass model
  events are covered because it keys off routes, not models.
- A planned set (no jam) has its own presence channel, `set.{id}` (agreed 2026-12-23), for anyone
  who can view the set (`SetPolicy::view`: the people involved). The middleware also works out the
  planned sets from the route (`SheetJams::plannedSetsForRoute`, before and after) and broadcasts
  `PlannedSetChanged` (`sheet.changed`, `{set_id, by}`), so scheduling or unscheduling tells both
  the set's page and the jam. In the SPA `LiveSheetProvider` joins `channelOf(id)`: `set.{id}` for a
  planned set's stand-in sheet (negative id), else `jam.{id}`. A planned set deleted while its page
  is open says "This set isn't here any more."
- Events carry no sheet data: the SPA **refetches** the sheet, so reads go through the same
  policies. It never patches the cache from event payloads.
- The page shell gives the SPA where to connect (`<meta name="app-live">`, `LiveConfig`), so a
  deploy needs no `VITE_` variables. No meta (tests, local without Reverb): no socket.
- The API client sends `X-Socket-ID`; `by` lets your other phones and tabs skip the tint.
- While connected the sheet still refetches every 60s; without a connection, every 10s while the jam
  is on and 30s otherwise.
- On the sheet (`features/sheet/liveSheet.tsx`), agreed 2026-12-21, no locks:
  - notes someone else changed get a 2s tint (`.note-changed`, a static ring under reduced motion);
  - "Jo is editing this set (too)", from whispers of which sets each member has open (Edit, Options,
    description, collaborators, reorder);
  - a set you have open that someone deletes closes with "Hana deleted Soul corner";
  - a text box someone else saves while you type keeps your words and asks: Keep yours / Use Jo’s
    (`useSharedText`);
  - Undo on a note only runs if the note is as you left it, otherwise "Sam’s on lead guitar now, so
    that can’t go back" (`useUndoUnlessChanged`). With live updates the cached version is always
    current, so the server's version check alone no longer catches this.
- Connection notice, on the sheet only: "No connection · last updated 9:41" after 10s without a
  connection (never before the first connection), then "Connected again" for 3s. Say
  "connection", never "live".
- Back office: forms refuse to save over a change made after they opened (`version` for jams and
  sets, `updated_at` via `SavedSince` for the rest). No live updates there.

- Back office › Connection (`App\Filament\Pages\Connection`, `LiveHealth`, 2026-12-21): whether
  broadcasting is Reverb and set up, whether the app reaches the Reverb server (its HTTP API, timed),
  where phones are told to connect, and who has each jam's sheet open with a connection (presence
  channel members). Anyone not listed is on the 10–30 s fallback.

- A part's line you have open (who plays, or Swap) whose part someone else takes closes and says
  what happened, "Sam took drums on Valerie", not "got there first": having it open doesn't mean you
  were about to take it (`useTakenWhileOpen`, 2026-12-21). Only changes
  someone else made count, so your own picks never trigger it.

## Poor signal and offline
- Every everyday action is an optimistic update: the screen changes immediately.
- Writes made offline are queued on the device and replayed in order when the connection returns.
  Each queued write keeps its `version`, so a conflicting replay gets a 409 like any other.
- A quiet connection marker near the jam's name shows "Saving…" or "Offline, will save when you're
  back" only while something is waiting. Never a blocking dialog or banner. A save still going
  after 10s says "Still saving · slow signal" (`STILL_SAVING_MS`, agreed 2026-12-29).
- A slow save never flips back on screen: while any save is waiting, a refresh that comes back
  is kept back (`structuralSharing` in `lib/query-client.ts`), and the pages fetch again once
  nothing is waiting. The app's own writes into the cache (`setQueryData`) always show.
- When a write finally fails, the sheet says which change didn't save and puts the slot back as
  the server has it.
- Pages opened this visit stay readable offline (from the in-memory query cache). Nothing keeps
  them across a reload yet: that needs a persistence package, not approved.
- Never a blank page (agreed 2026-12-29, mock-up https://claude.ai/artifact/TqCT7ca3aLhtPZdEZoj88R):
  - The code for every page is fetched quietly 3 s after the app starts (`lib/offline/pageCode.ts`),
    so changing page never needs the network for code. Before this, a page's code failing to load
    offline made the app (and TanStack's lazy loader) reload, leaving the browser's own error page.
  - `onMissingCode` (`lib/newVersion.ts`) only reloads for a new build while the browser is online.
  - A page that can't open shows `PageTrouble` (the router's `defaultErrorComponent`): the place's
    heading and a red note. No signal: "Can't reach Backstage", tried again by itself on `online`.
    The server's 404: "This page isn't here". Anything else: "This page didn't open" with Try again.
  - The first load shows "Backstage · Loading…" on the desk's colour, written into
    `app.blade.php` with its own styles, so it shows before the app's code arrives. Until the first
    page is ready, `PagePending` keeps showing that screen (`FirstLoad`), not bare placeholders.
  - `public/sw.js` keeps the app's code (`/build/assets/`, named by contents) once fetched, for
    everyone (`lib/offline/keepCode.ts`): only the first visit after a new version waits for code.
    The production host's own cache header for those files is 4 hours, which the repo can't change.
  - A tap is answered at once: a page whose data takes over 300ms shows `PagePending` (placeholders)
    instead of leaving the old page up (`defaultPendingComponent`).
  - With no signal a page's card placeholders (`Placeholder shape="card"`) show the same "Can't
    reach Backstage" note, since its queries are paused until the signal's back.
- Keep requests and responses small; the sheet is fetched once and then refreshed per set.

## Tests
- API tests for 409 on stale versions and for two concurrent takes of the same slot.
- Live updates: `LiveUpdatesTest` (which jams hear about a change, channel access, shell config)
  and `liveSheet.test.tsx` (tint, editing, deleted set, typing clash, connection notice, Undo).
  Browser tests run without Reverb; an offline change replaying is still to come. `PoorSignalTest`
  opens a page with no signal (by firing the browser's `offline` event) and sees it load once back.
