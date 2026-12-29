# Importing v1 Data

v2 starts from a clean database and imports v1's data. Nobody re-registers or re-enters a set.

## Hard rules
- The importer reads v1 through a separate `legacy` database connection that is **read-only**.
  Never write to it, never run migrations against it.
- Every run is idempotent. A `legacy_imports` table maps (v1 table, v1 id) → (v2 model, v2 id).
  Re-running updates or skips mapped rows; it never duplicates them.
- `--dry-run` writes nothing to v2 and produces a report: counts in and out per table, rows that
  couldn't be mapped and why, and the songbook review list.
- Review decisions (merge, keep separate, fix title) are stored and reused on every later run.
- Song matching uses the songbook normaliser only (`domain/songbook.md`).
- Password hashes and social logins carry over unchanged. Never re-hash or reset them.

## Mapping
| v1 tables | v2 |
| --- | --- |
| `users`, `social_accounts` | Person (account) + social logins |
| `songs` (a copy per set) | Song (matched) + Set song |
| `jam_standard_songs`, `jam_standard_slots` | Song flagged standard + usual parts |
| `slots` | Slot; `manual_performer_name` becomes a guest Person |
| `slot_types`, `slot_type_conflicts` | Parts + conflict rules |
| `jam_session_attendances`, `jam_session_sign_ins` | Attendance (one per person per jam) |
| `jam_standard_user_slots` | "I can play this" |
| `band_templates`, `band_template_slots` | Not imported: dropped now songs are crowdsourced (user decision 2026-12-19) |
| `slot_assignments`, `song_requests`, `jam_standard_song_requests` | Swaps and asks: pending ones for upcoming jams only; answered ones dropped. Standard suggestions are not imported (removed 2026-12-29) |
| `attachments` | Back burner (user decision 2026-12-19): lyrics and tabs come from the Genius and Songsterr searches |
| `jam_sessions`, `sets` | Jam, Set (deleted ones dropped) |
| `notifications`, `notices`, `notice_dismissals`, `notification_push_subscriptions` | Not imported |

## How it runs
`php artisan app:import-v1 --dry-run` reports; `--force` imports without asking. Code lives in
`app/Import/` (`LegacySource` reads, `LegacyMap` is `legacy_imports`, `ImportReport` counts,
`LegacyImporter` maps). A dry run does the whole import in a transaction and rolls it back, so its
counts are exact. Re-runs skip rows already mapped and pick up new ones.

Decisions built into the importer:
- An account whose email (any case) is already in v2 is reused, not duplicated.
- Deleted v1 accounts become "Former member" people with no login.
- `slot_coverage` "can" entries become the parts a person plays.
- Jams: closed or archived → Finished (sign-ups closed), live → In session, else Upcoming.
  `jam_manager_id` becomes the host.
- Slot names match a part's key or name ignoring case and spacing; unknown names are written in
  as non-standard parts.
- A hand-written performer becomes one guest per name per jam (per set for planned sets).
- v1 only knew whether a whole set was performed, so every song on a performed set is imported as
  played at that time.
- If v1 has the same person twice on one song, the second slot comes across free and is reported.
- Per-set song copies resolve to one songbook song by exact normalised match; new songs keep the
  clean display title. Near matches are kept separate and listed for review.
- Social logins are counted and reported until v2 has social login.

In the back office (agreed 2026-12-21): App › Import from v1 (`App\Filament\Pages\ImportFromV1`,
`App\Import\LegacyUpload`). An admin uploads v1's SQLite file or its `.gz` backup; it's stored
privately in `v1-imports/` on the default disk and checked straight away (a dry run). Near matches
are decided in a Songbook review table on the same page (Same song / Different song / Fix the
title or artist, saved with `SongDecisions`). Import runs the real thing. The upload is deleted
after the import, when it fails the v1 check (not SQLite, or missing v1's tables), when replaced
by a newer one, or after an hour (checked whenever the page loads, so no scheduler is needed).
Each run copies the upload to a local temp file and points the `legacy` connection at it for that
run only, then puts the connection back; the command line still uses the configured connection.

Keep the query count low (agreed 2026-12-21): production's database is across a network, so every
per-row query costs milliseconds and a slow run outlasts the request. `LegacyMap` reads
`legacy_imports` once and writes it in batches; existence checks use sets loaded once per table;
rows that need no id back (usual parts, "I can play this") are inserted in batches. The real v1
backup takes about 2,900 queries per run (was 8,500); a re-run about 125. The page keeps the last
finished import's report in the cache for 30 days, so it still shows if the browser gave up waiting.

Songbook review: `app:import-v1 --review` does a dry run, then asks about each near match: same
song (merge), different song (keep separate), fix the title or artist, or decide later. Answers go
in `legacy_song_decisions`, keyed by the v1 song's normalised title and artist (so one answer covers
every per-set copy), and apply on every later run. Merges store the songbook song's title and
artist, not its id, so they still work on a fresh database. A merge whose song is missing goes back
on the review list.

v1 had no social logins in use at the last dry run (0 rows), so none are imported yet. Swaps and
asks are imported when v2 has those features. v1's app notices aren't imported yet: they're kept as
Announcements in the back office, but how they work is still to be discussed.

Deleted jams and sets (v1's recycle bin) are dropped, with their songs and slots (decided
2026-12-18). v2 has no recycle bin, so they would show up as live sets. The report counts them.

Swap and ask history is dropped (decided 2026-12-18): v1 never shows an answered one again. Only
pending swaps and asks for upcoming jams come across, once v2 has swaps and asks.

## Tests
Importer tests build v1-shaped rows in a test `legacy` schema with plain inserts (not v2
factories), run the import, and assert the v2 result and the mapping table. Cover re-running,
dry-run writing nothing, and each mapping row above.
