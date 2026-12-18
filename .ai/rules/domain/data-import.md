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
| `band_templates`, `band_template_slots` | Quick sets |
| `slot_assignments`, `song_requests`, `jam_standard_song_requests` | Swaps, asks, standard suggestions: pending ones for upcoming jams |
| `attachments` | Attachments, with the stored files copied |
| `jam_sessions`, `sets` | Jam, Set |
| `notifications`, `notices`, `notice_dismissals`, `notification_push_subscriptions` | Not imported |

Still open in the brief: whether soft-deleted jams and sets are imported, and whether old swap and
request history is kept. Until settled, the importer skips both and reports their counts.

## Tests
Importer tests build v1-shaped rows in a test `legacy` schema with plain inserts (not v2
factories), run the import, and assert the v2 result and the mapping table. Cover re-running,
dry-run writing nothing, and each mapping row above.
