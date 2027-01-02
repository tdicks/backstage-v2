# Permissions and Abilities

The server decides who can do what. The SPA only reads the answer.

## Roles
- **Set owner:** full authority over their set: name, settings, songs, parts, slots, asks, and
  who helps run it.
- **Helper** (`collaborators` in the model, agreed 2026-12-19): acts on behalf of the owner (songs,
  parts, rubbing out taken parts, closing sign-ups, rubbing out the set, putting names in when the set's
  sign-ups are closed) except renaming the set or choosing helpers. Owners add helpers directly (no
  ask; they're told), only people with an account, and a helper can leave. `SetPolicy::runs()` is
  the one check for "owner or helper".
- **Handing a set over** (agreed 2026-12-23, `SetPolicy::handOver`, ability `hand_over`,
  `PUT sets/{set}/owner`, action `HandOver`): the owner, or the jam's host or an admin, makes someone
  with an account the owner. The old owner stays on as a collaborator and everyone stays on their
  parts. Not on a finished jam. Undo sends `undo` (taking back the new owner's notice) and
  `previous_owner_stays: false` when the person handing it back wasn't a collaborator before; whoever
  just handed it over can Undo for ten minutes though they no longer own it (a cache key per set).
- **Host:** runs a jam on the night: live view, running order, checking people in, closing the session.
  The host and admins feature sets (`SetPolicy::feature`, ability `feature`, agreed 2026-12-21):
  only sets on a jam, until it finishes; the people running a set can't feature it.
  (Who can host is an open question in the brief.)
- **Admin:** global authority, but acts as a set manager only when owner or collaborator. Only
  admins add, change or delete jams and look after venues (a jam's host can't edit its details).
- **Person with an account:** puts their own name in free slots, takes it off, asks to swap, asks
  for a song, adds to the songbook, starts and runs their own sets. Starting a set needs the jam
  to have sign-ups open (admins can start one any time before it finishes).
  Signing up needs only the jam's and the set's sign-ups open. A set's `anyone_can_take` (v1's
  "free for all", off on most imported sets) is not checked until v2 has sign-ups by request;
  checking it locked members out of imported sets with no way in (fixed 2026-12-21).
- **Guest:** a written-in name with no account; never logs in, so has no abilities of its own.

The people running a set choose who plays (`SlotPolicy::manage`): put a member or guest straight
on, ask members (only accounts can be asked), take anyone off. Only the person asked answers an ask
(`SlotAskPolicy::answer`). Nobody else can sign up for a held part.
The set's description, song notes and song order are `SetPolicy::manage` (owner and helpers, or
the host/admin overriding); a new order must list every song once and keep played or skipped songs
in place (`ReorderSongs`).

Asking for someone else's part (`SlotPolicy::askToSwap`): any account, for a part held by another
account, on a set with sign-ups open that hasn't been played. Only the holder answers, and only the
asker stops asking (`SwapAskPolicy`). Denials for a closed or played set carry the code `closed`;
the others are sent as `ask_to_swap_refusal` so the sheet can say why.

Planned sets (no jam yet, agreed 2026-12-21): anyone with an account plans one (`SetPolicy::plan`).
It's between the people involved (`SetPolicy::involves`): those running it, those on its parts and
those asked to play one. Only they see it (`SetPolicy::view`; anyone else, admins included, gets a
404) and it's on their Sets page under Planned. Putting someone on a part, or asking them, shows them
the set but doesn't make them a helper. They put their own name on its free parts (`SlotPolicy::signUp`,
with the usual clash and held-part rules; the set's sign-ups switch doesn't apply); everyone else is
told "This set isn't on a jam yet." The people running it put people on and ask members to play
(`askToPlay`), as on a jam (agreed 2026-12-21). Asking to swap waits for a jam. Whoever runs it
puts it on a jam (`putOnJam`: same rule as starting a set there) and takes it back off
(`takeOffJam`) until a song on it has been played (after the jam has finished too, so an unplayed set can go on another jam); so can the jam's host and admins (agreed 2026-12-24; the owner is told). For Undo an admin can put it back on any jam, the host only on the jam it came off (`sets.unscheduled_from_jam_id`).
The same people can move it straight onto another jam that's coming up and taking names
(`moveToJam`, user decision 2027-01-02: "not on my jam, perhaps yours?"), names on parts and all,
to the end of that sheet. Undo moves it back, for the host of the jam it came from too.

Editing someone else's set (agreed 2026-12-21, mock-up https://claude.ai/artifact/UkX4T7QjJNUG2TtwphiRRM):
the jam's host and admins can do everything the owner can on a set they don't run, until the jam
finishes (`SetPolicy::overrides`, used by `manage`, `rename`, `manageHelpers`, `askToPlay` and
`SlotPolicy::manage`/`takeNameOff`). On a planned set (no jam), admins can do the same if they can see it, because they're on it or asked to play (agreed 2026-12-26); planned sets they aren't on stay private, even to admins (they see them only in the back office). Look for performers (`is_looking_for_performers`, `look_for_performers` ability, agreed 2026-12-26, mock-up https://claude.ai/artifact/AbGjiiuRRwUAw3wVNxoMSw): the people running a planned set, or an admin editing it, can pin it up so everyone sees it (Sets › Everyone's, `when: looking`) and can put their name on its open parts; Stop looking keeps the names on it. On a jam it doesn't apply. `put_on_jam` also covers an admin editing a planned set. The set's `edit_as` (`host`, `admin` or null) tells the app;
it hides those controls (`features/sheet/editAs.ts`) until they tap Edit at the top right of the set's
page, which shows "Editing {owner}'s set as admin" (amber, shield icon) until they tap Done. On the jam
itself they only choose who plays (agreed 2026-12-24, mock-up https://claude.ai/artifact/MqXrzk8rcjPHW6GvFYuQyi):
a cog left of the ⌄ on someone else's open set card shows "Editing as host" (or admin) and makes every
part tappable, with the runner's who-plays trays but no song or part tools, no
options; Manage set › is there for the rest. The owner gets one grouped notice
(`Notices::setChanged`) either way. The back office still never tells anyone this way.

Ticking songs off as played (`SetPolicy::tickOff`, ability `tick_off` on the set, agreed
2026-12-19): the people running the set, the jam's host and admins (on any set), from the day of
the jam. Once the jam has finished only the host and admins can tick or untick a song, to put
the record straight (user decision 2027-01-01; until then admins only). There's no practical
"set host"; that's only ever a delegated role.

Running the night (agreed 2026-12-19, abilities on the jam sheet; `JamPolicy::hosts` = admin or
the jam's host):
- `start_jam`: host or admin, on the day, before it's in session. "Start the jam" is the only way a
  jam goes live (user decision 2026-12-30: nothing may run every minute, the app scales to zero on
  Laravel Cloud). Once its start time (19:00 if none) has passed, `tonight.is_due` asks the host on
  the jam page; everyone else reads "Starting soon", never who starts it (an admin can too). A jam
  nobody started is finished by the daily `jams:close-past` once its day is over.
- `finish_jam`: host or admin, once in session (or on/after the day). Only manual; it locks the jam.
- `reopen_jam`: host or admin, once finished. "Open the jam again" puts it back in session (Undo
  finishes it again); the back office can also send it back to upcoming and take names again.
- `move_on` (Start a set, Finished, Off stage; Next song, Skip and End set went from the app on 2026-12-25, ticks move the night): host, admins, and whoever is on stage (the current
  set's owner, helpers and anyone holding a part on it). Every move sends the song it moved from
  and is refused with 409 if the night has already moved on.
- Free jams (user decision 2027-01-02): adding, Edit and Remove follow `JamPolicy::plan` (host or
  admin, any jam not finished); the empty stage's "Start free jam" also needs `move_on`.
- `arrange` (the run sheet: ↑ Up / ↓ Down, Put on now, Not tonight, Bring back; also names the view "Run sheet"): host or
  admin, on the day or in session, until finished. The running order never changes the sheet's
  order, so nobody's ability to manage or add sets depends on it.
- Starting a set when nothing's on (`POST jams/{jam}/tonight/sets/{set}/start`), clearing the
  stage (`DELETE jams/{jam}/tonight/stage`: Off stage, and Start's Undo), Finished
  (`POST jams/{jam}/tonight/sets/{set}/finish`) and putting a set back on stage as it was
  (`POST jams/{jam}/tonight/sets/{set}/back-on-stage`, Undo for Finished, Off stage and Put on now) use
  `move_on`: with nothing on, that's the host and admins.
- `aim` (aim a set at a time, `PUT jams/{jam}/tonight/sets/{set}/aim`, agreed 2026-12-24): host or
  admin, any day until the jam finishes, so an aim can be noted when it's said. On the jam's
  abilities for the running order's ⋯, and on each set (`SetPolicy::aim`) for its Options; a
  set's ⋯ shows for `aim` alone, offering only Aim at.
- `reset_played` on the set (`SetPolicy::resetPlayed`, agreed 2026-12-20): "Not played"
  clears played and skipped on the set and every song on it. The jam's host and admins, whenever the
  set is on a jam, finished jams included (user decision 2027-01-01; before that, `arrange` until the
  jam finished and admins only afterwards). Its runners can't. While the jam is on, the set goes back in line right after the
  set on now, so it never takes over. The reset answers with `meta.was`; sending that back to
  `restore` is its Undo.

Checking in (agreed 2026-12-20, `JamPolicy::checkIn` / `checkInOthers`, abilities `check_in` and
`check_in_others` on the jam sheet): everyone checks themselves in ("I'm here"), from an hour before
the start (18:00 with no start time) or once the jam has been started, until it finishes
(`RunningOrder::isCheckInOpen`). There's no QR or door code: people turning up and tapping is
trusted. The host and admins can also check anyone in or out and write a guest in at the door.
Admins can still do that after the jam finishes (the back office's Who was there).
Writing in a guest (agreed 2026-12-27, `JamPolicy::writeInGuest`, ability `write_in_guest`): any
member while check-in is open, say for friends new to the jam; members check themselves in, so
checking other members in or out stays with the host and admins. Who wrote a guest in is kept on
that night's attendance (`written_in_by_person_id`, also set when a guest is written onto a part),
lets them Undo it (`checkIn` allows the writer for that guest), and shows to the host and admins
on the guest's card while the jam is on (`PersonCardResource` `tonight`).

Back office (agreed 2026-12-20): `JamPolicy::restore` (bring back a deleted jam) and
`VenuePolicy::delete` are admins only. `SetPolicy::restore` (bringing back a rubbed-out set or song,
the Undo of rubbing out) is admins, or whoever can `manage` the set. `SetPolicy::correct` is the
back office's override (admins, any time, on any set); the app never uses it.

Clashing parts (agreed 2026-12-20): `signUp` with swapping (`abilities.swap_to`) allows a clash, and
the clashing parts come off in the same write. Putting someone on, asking them, and asking for a
part allow a clash too; the clashing parts come off when it lands. `SwapBack` (Undo) is the person
themselves, or whoever can `manage` the slot; it only puts names back on free parts of the same song.
Former members can't be checked in.

Once a jam has finished it is locked: nothing changes except by admins, who can amend things as
needed to put the record straight (user decision 2026-12-19). On any set at a finished jam an admin
can start a set, rename it, change its songs and parts, put names on or take them off, and tick
songs off (`SetPolicy::isAdminCorrecting`). Nobody can be asked to play, ask to swap or answer an
ask then (`SetPolicy::askToPlay`, ability `ask_to_play` on the set, hides "Ask Jo" on the sheet),
helpers stay as they were, and nothing about a finished jam sends a notice.

Avoid approval steps for someone who already has authority (an owner never asks themselves).

## State that affects permissions
- Jam: sign-ups open or closed; in session; closed.
- Set: sign-ups open or closed; anyone can take it (claimable); taking asks for songs; performed.
- Slot: free, taken by you, taken by someone else.

## Where each rule lives
1. **Policy** (`app/Policies`): the yes/no for a person, a thing and its state.
2. **Action** (`app/Actions`): calls the policy and refuses if not allowed. Actions are the only
   enforcement point, so no path skips the check.
3. **Abilities in the resource:** every resource the UI can act on includes an `abilities` object,
   built from the same policies. Keys are verbs from the product's language in snake_case:
   `{"sign_up": true, "take_name_off": false, "ask_to_swap": true, "rub_out": false}`.
4. **SPA:** renders controls only from `abilities`. Never re-derive a permission from state on the
   client. A control that isn't allowed isn't shown (principle 5), except "Sign-ups closed", which
   is shown as the slot's state ("Closed").

## Changing a permission
Update the policy, check the action calls it, update the abilities keys, and add API tests that
assert both the refusal and the `abilities` payload for each role and state combination touched.
