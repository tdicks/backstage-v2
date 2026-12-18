# Concurrency, Realtime and Poor Signal

Everyone sees the same sheet, often on weak pub signal. These rules make that work.

## Optimistic concurrency
- Mutable shared models carry an integer `version`, incremented on every write.
- Writes send the `version` the client last saw. A stale version returns **409** with the current
  resource. The UI shows the current state and, for a slot, who got there first.
- Taking a free slot is decided by the database (a conditional update or unique constraint), not
  by a read-then-write in PHP, so two simultaneous taps can't both win.

## Realtime
- Laravel Reverb; private channels per jam (`jam.{id}`), per set (`set.{id}`) and per person
  (`person.{id}`), authorized in `routes/channels.php`. Guests may join only their jam's channel.
- Actions dispatch small "changed" events (`SlotChanged`, `SetChanged`, …) carrying ids and the
  new `version`, not full payloads.
- The SPA **invalidates** the matching queries on an event; it never patches the cache from
  event payloads.
- Don't broadcast an event back to the device that caused it (use `toOthers()`).
- If the socket is down, queries fall back to polling on an interval.

## Poor signal and offline
- Every everyday action is an optimistic update: the screen changes immediately.
- Writes made offline are queued on the device and replayed in order when the connection returns.
  Each queued write keeps its `version`, so a conflicting replay gets a 409 like any other.
- A quiet connection marker near the jam's name shows "Saving…" or "Offline, will save when you're
  back" only while something is waiting. Never a blocking dialog or banner.
- When a write finally fails, the sheet says which change didn't save and puts the slot back as
  the server has it.
- The last loaded sheet stays readable offline.
- Keep requests and responses small; the sheet is fetched once and then refreshed per set.

## Tests
- API tests for 409 on stale versions and for two concurrent takes of the same slot.
- Pest browser tests with two people on one sheet: a change in one appears in the other without a
  reload; an offline change replays when back online.
