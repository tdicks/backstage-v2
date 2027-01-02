# Core Model

Four core things. Three links between them, which is where the rules live. Everything else is
built around these and must name which one it belongs to.

## Core things
| Model | Is | Notes |
| --- | --- | --- |
| Person | Someone who plays, hosts or organises | Either an account or a **guest**. |
| Song | An entry in the one shared songbook | Has usual parts. "Standard" is a flag, not a separate model. |
| Jam | One night at a venue | Which set is on stage (`on_stage_set_id`, agreed 2026-12-24: null when nothing's on; the jam goes live empty, Finished, Off stage or Not tonight clears it, Start puts one on). Date, optional start and end times (`end_time`, agreed 2026-12-24: earlier than the start means the next morning; new jams from the app default to four hours after the start, and an end nobody has touched follows the start) and venue (venues are a saved list with addresses). Sign-ups open or closed; in session or closed; a running order on the night (`sets.running_order`, separate from the sheet's `position`; sets with none come after, in sheet order). Only the set on stage is stored, with when it went on (`on_stage_at`); the song on now follows the host's ticks like a pen on paper (agreed 2026-12-25): the first song left after the furthest song ticked since the set went on, so ticking a later song passes over the gap. With nothing left after the furthest tick there's no song on now, but the set stays on stage until the host says Finished (agreed 2026-12-25): then it counts as played. Off stage keeps it in line; putting it on again later starts from its first song left (`App\Support\RunningOrder::nextSongIn`). |
| Set | A group of songs run by one person | Belongs to a jam, or to no jam yet (planned in advance). Has an owner and collaborators. A free jam (user decision 2027-01-02) is a set with `free_jam_minutes` and no songs, which the host adds to the order (`App\Actions\Jams\FreeJams`); `Set::ofSongs()` leaves free jams out of set lists. `started_at` is when a set last went on stage, so a finished free jam knows how long it ran. A free jam's `description` is the set's; `free_jam_notes` are for the host and admins; who's playing is `free_jam_players` (a person, or a written-in `name` with no person, in order). The host or an admin can aim it at a time (`aimed_at`, agreed 2026-12-24): a time not to start before (agreed 2026-12-25). The estimate waits for it and the sets after count on from there, so an aim is never "early", only on time or late. |

## Links
| Link | Joins | Rules that live here |
| --- | --- | --- |
| Set song | Set ↔ Song | Position in the set, notes, who asked for it, and when it was played (`played_at`; null until ticked off, even once its set or jam is over, because songs get skipped; `skipped_at` when skipped on the night). The songbook's play counts use this. |
| Slot | Set song ↔ part ↔ Person | Free, taken, or sign-ups closed. A person can hold several parts on a song (sing and play guitar) but never the same part twice. Part conflict rules (e.g. can't drum and sing lead) apply. |
| Attendance | Jam ↔ Person | Going (stored as `coming`), optionally arriving around a time (`arriving_at`, agreed 2026-12-24; forgotten on Not going), then checked in at the door. One record per person per jam. |

## Built around them
Asks (`slot_asks`: a member asked to play a slot by someone running the set; several per slot,
first "I'm in" wins, the rest are soft deleted; a slot with asks is held), swap asks (`swap_asks`: a member asking the holder for their part;
only counts while that holder is still on it and until the set is played; dropped whenever the part
changes hands; the holder chooses between several), "I can play this" (person ↔ part ↔ song), collaborators,
attachments, activity and notifications, settings, quick sets. A new model that fits none of the
core things or links fails the feature-fit test.

## Estimated times
`App\Support\Timings` (agreed 2026-12-24) works out the running order's times afresh on every
sheet, from what's still to come, so nothing drifts or needs correcting. Songs take their length,
or 4½ minutes. Between songs, each part whose person changes costs clearing off
(`parts.clear_seconds`) plus setting up (`parts.setup_seconds`); someone moving instrument counts
on both parts, and an open part costs nothing (nobody's there to change; until 2026-12-24 it wrongly counted every song as a change). A changeover is the slowest part plus 30s
for each other part changing, at most 5 minutes; between sets it's the same, last song to first.
A set gets no time unless its owner is going (here, once check-in opens). Shown times and lengths
go up to the next 5 minutes. Who's missing, and when they said they'd arrive, only goes to the host
and admins.

## People and accounts
- `people` holds everyone who can appear on a sheet; `users` holds login accounts only. Every
  account has exactly one person (`people.user_id`, unique); a guest is a person with no user.
- Slots, attendance, set ownership and everything else point at a **person**, never a user.
- Create accounts with `App\Actions\People\CreateAccount`, which makes the person too, or keeps a
  guest's person when they sign up. Factories do the same (`Person::factory()->account()`).
- Parts (vocals, bass, …) are a table. **Standard** parts (seeded by migration; the importer adds
  v1's list, matched by `key`) are the common set: shown first, used by song templates and "parts
  you play" highlighting. Set owners, and any member on You › About you (What you play), can **write in** a
  part ("Sax"); it joins the shared list at once, with who added it (crowdsourced like the
  songbook, user decision 2026-12-19). Writing in a name that already exists (ignoring case and spacing)
  reuses that part. Admins (back office › Parts) merge near-duplicates (`App\Actions\Parts\MergeParts`:
  players, slots, songs' usual parts, "I can play this" and clashes move to the kept part; the
  others are retired with `merged_into_part_id`, and writing in an old name finds the kept part),
  promote a written-in part to standard, retire parts, and mark the defaults for new songs
  (`is_default`). Clashes are per pair (arms, voice, where you stand); a written-in part has none
  until reviewed: "No clashes set" lists those (`Part::clashesToCheck`, cleared by saving, via
  `clashes_reviewed_at`), and "Copy clashes from…" starts from a part that plays alike. `person_parts` holds what someone plays
  (You › About you, What you play: saved on each tap, Undo on taking one off, no main instrument; it feeds
  "Plays bass" quick picks and isn't shown anywhere else); `part_conflicts` pairs that one person
  can't cover on the same song.

## Guests
- A guest is a Person with a name and no account, written in by a host or set owner. Guests never
  log in: self-service guest sessions were dropped (user decision 2026-12-19); someone with a phone
  joins with a member's invite instead (`api/authentication-and-guests.md`).
- Admins match guest names to members in back office › Guest names (one row per name, ignoring
  case and punctuation; "This is…" → `App\Actions\People\MatchGuest`, which tells the member) and
  merge names that were one guest (`MergeGuests`). Both use `MovePersonHistory`: slots,
  attendance, asks, "I can play this" and parts move; duplicates drop (a duplicate slot is left
  free); the guest's row stays with `merged_into_person_id`. Members claiming a guest name
  themselves is a later idea, only if needed (user decision 2026-12-19).
- Guests can't own sets, propose swaps or add to the songbook.

## Leaving
Deleting an account anonymises the Person: name becomes "Former member", contact details and
logins are removed, slots and attendance stay so history adds up. Songs they added stay in the
songbook without their name. Never cascade-delete a Person's slots.
- Admins do it from the back office ("Remove from Backstage…", typing the name to confirm;
  `App\Actions\People\RemoveMember`, user decision 2026-12-19). The user row stays so nothing
  that points at it breaks (`invited_by_user_id`, set ownership, slots): name "Former member",
  email `removed-{id}@backstage.invalid`, no password, devices, sessions, notices or parts, not an
  admin, can't invite, and `removed_at` set, which locks the account out for good
  (`User::isRemoved`, `isLockedOut`, `notLockedOut`). Parts they held on sets not yet played are
  freed and their open asks dropped; whoever runs each of those sets is told (user decision
  2026-12-19). Played sets keep them as "Former member".

## Data rules
- Mutable models people edit together (Set, Set song, Slot, Jam) carry a `version` column for
  optimistic concurrency. See `api/concurrency-realtime-offline.md`.
- Deleting something that can be put back is a soft delete so Undo works.
- Every model gets a factory with states for its meaningful conditions (e.g. `guest()`,
  `notTakingNames()`, `inSession()`).
