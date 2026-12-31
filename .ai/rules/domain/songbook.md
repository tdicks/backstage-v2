# Songbook

One shared, crowdsourced songbook. Every set song points at a songbook Song. There are no per-set
copies of songs.

## Adding a song
Lookup order when someone writes a song on the sheet:
1. The songbook, standards first.
2. Songs found online (Deezer).
3. "Write in": adds a new Song to the songbook for everyone.

Deezer (`app/Support/Songbook/Deezer.php`, open search, no key): the server asks, never the phone,
and keeps answers 10 minutes. `GET songs/deezer` and `GET artists` (throttle `lookups`) say
`meta.reachable: false` when Deezer can't be reached; the sheet then says so in one quiet line and
everything else still works. Favour original recordings (user decision): drop live takes, covers,
karaoke, tribute, remix, acoustic and similar by version tag, the bracketed or dashed end of the
title, album title or artist (never the title's own words: "Live and Let Die", the band Live);
keep one recording per song, the most played (`rank`); leave out songs already in the songbook.
Deezer's search results carry no album type (`record_type` needs an album call each), so this is
by name. A song added from Deezer stores `source = 'deezer'`, `source_id` and `duration_seconds`;
an existing song without a source picks them up. "Who's it by" suggests songbook artists, then
Deezer's spellings (metal names are hard to spell). Tests use `Http::fake`; never call Deezer.

Year and genres (agreed 2026-12-30, the first step of part suggestions): `songs:look-up-details`
runs once a day at 04:17 (never every minute: the app scales to zero on Laravel Cloud, user decision
2026-12-30) and asks Deezer about up to 500 songs not yet checked, one every half second (`details_checked_at`), every
song whether added from Deezer or written in (`App\Actions\Songbook\LookUpSongDetails`). It reads
up to three albums the original recording is on: the year is the earliest that isn't a compilation
(Deezer's years are often remasters), genres are Deezer's broad ones ("Soul & Funk"), up to three,
most seen first, kept in `genres` / `genre_song` in order. A song Deezer doesn't know is still
marked checked; when Deezer can't be reached or is over its limit nothing is marked and the run
stops. Renaming a song checks it again. An admin's year or genres (back office › Songs › Edit) set
`details_set_by_admin`, and the daily run never overwrites them. Back office › Songs › "Look up
genre and year" (user decision 2026-12-31) asks Deezer about one song at once: what Deezer knows
replaces the year and genres, even an admin's, and hands the song back to Deezer; when Deezer
doesn't know it or can't be reached, it says so and nothing changes. A merge keeps the kept song's details,
else a merged song's. The song page's first fact is "Soul & Funk · 1972" (`TagIcon`), either half
alone when only one is known, and no line when neither is. A later source (MusicBrainz, for detailed
styles) adds genres alongside and may replace years, never an admin's.

A new song's parts start as the default parts: those marked "Default for new songs" in back office
› Parts (vocals, lead guitar, bass and drums to begin with; the standard parts if none are marked). People looking after the songbook define a song's own parts; whoever runs
a set changes them on the sheet, and the song's usual parts are what a set starts from next time.
There are no band templates (v1's "band templates" are dropped now songs are crowdsourced, user
decision 2026-12-19).
Suggesting parts with AI is a later idea that needs dependency approval. Every song links out to a
plain lyrics search (Genius) and tab search (Songsterr), built from title and artist with no key.

A person with an account can add songs. The person who added a song and admins can edit it. Admins
merge duplicates in the back office (Songs); a merge re-points every set song and "I can play this"
to the surviving Song, which keeps its own usual parts (or takes a merged song's if it has none),
becomes a standard if any merged song was one, picks up a missing Deezer link, and takes over v1
import records. The merged songs are then deleted (`App\Actions\Songbook\MergeSongs`).

## Matching
All matching goes through one normaliser in `app/Support/Songbook/`, used by the live lookup and
the v1 importer alike. Never compare raw titles anywhere else.

The normaliser, for title and artist:
- lowercases, removes punctuation and accents, collapses whitespace
- drops a leading "The" and treats "&" as "and"
- strips version tags in brackets or after a dash: Remastered, Remaster (with or without a year),
  Live, Live at …, Radio Edit, Single Version, Album Version, Mono, Stereo, Demo, Bonus Track,
  Deluxe, Edit
- drops "feat." / "ft." / "featuring" credits from the artist (and from the title, where online
  sources put them)

So "Enter Sandman", "Enter Sandman (Remastered)" and "Enter Sandman (Live at Monsters of Rock
1992)" are the same song.

- An exact normalised match is the same song.
- A near match (small edit distance or high word overlap) is offered as "already in the songbook"
  in the lookup, and goes to the review list during import. Never merge near matches silently.
- The songbook stores the clean title. A truly different version (acoustic, medley) is written in
  as its own song.

## Tests
Normaliser rules are unit tested with real titles, including from v1 data. Every new stripping
rule adds a test for a title it must change and one it must leave alone.

## Standards
"Standard" is a flag on a Song with its usual parts. Admins mark standards in the back office
(Songs) with `App\Actions\Songbook\MarkStandard`, which tells nobody. There are no standard
suggestions (removed 2026-12-29, user decision): organisers see what's worth becoming a standard from
how often songs are played (Top performed order, the Played column). The `song.standard` notice type
stays only so notices sent before then still show.

## The songbook page (agreed 2026-12-19, mock-up https://claude.ai/artifact/MLMtgFFv3McynutnAN3ZFC)
- List (`GET songbook`): tabs All, Standards, You can play, and Here tonight on a jam day; standards
  first then A to Z. Search matches normalised title or artist; under the matches come Deezer's
  and "+ Add “x” to the songbook".
- Rows and part badges (agreed 2026-12-20, mock-up https://claude.ai/artifact/7QddUfbgHp4Wh9ghcD5cez):
  each song is its own card with a gap between (agreed 2026-12-20, so the list doesn't read as
  one block); the title takes the width with Standard on the right, then artist · plays, then a badge per part
  (the usual parts, or the default parts when it has none, then any other part you play on it) with
  how many people can play it: amber for nobody, green for someone, blue with a tick when you can
  (the count includes you). Tapping a badge says you can, or can't, play that part, with Undo; it
  changes at once and the title still opens the song's page. A last line says "N can play it".
  Worked out by `PartCoverage::forSongs`.
- Here tonight (agreed 2026-12-20): a tab only on the day of a jam (one in session, or upcoming
  and on today). It counts who said they're going until check-in is open and someone has checked
  in, then who's here (`PartCoverage::tonightPeople`). It lists songs anyone there can play, most
  of them first; badges count only them, and the last line says "full band" or "needs drums and
  keys". `meta.tonight` says how many and which way it's counting.
- A song's page (`GET songs/{song}`; layout in `frontend/screens/pages.md`): Lyrics, Tab, "+ Add to
  one of your sets" (sets you run at upcoming jams or planned; ones it's on are greyed; "+ Start a
  new set" at the next jam taking names), What you play (chips
  for the parts listed on the song only, or the default parts if it has none; user decision
  2026-12-19. A part you'd already said you play that isn't listed stays as a chip so you can take
  it off; the API refuses any other), "Who knows this song" (shown to everyone, user decision; on
  the day of a jam people there get a "Here" or "Going" tag and a usual part nobody there can play
  says so, from `tonight`), and Sets: `coming_up` (sets at jams not finished, in jam order, then
  planned sets the viewer may see, by `SetPolicy::view`) and `played` (count, since, and every set it
  was played in, newest first; the page shows five and "See all N" unfolds the rest).
- Fixing a song's title, artist and usual parts, and marking standards, is back-office work (Songs),
  not on the song's page (user decision 2026-12-29: "see how we get on"). The API endpoints are still
  there (`SongPolicy::edit`). A fix that matches another song is refused: that's a back-office merge.

## The same song twice at one jam
Agreed 2026-12-20 (mock-up https://claude.ai/artifact/Af2TLZK2paJburAZDairsa): nothing blocks it, it's
marked. Adding a song that another set at the same jam already has goes straight on with Undo
("Added Valerie · also on Priya's set"). Before you tap, the sheet's song search says "Also on
Priya's set" (or "Played tonight in Heavy hour · 21:40" once played), and the songbook's "Add to"
list says "also on Priya's set there" (`your_sets.*.also_on`). On the sheet both copies carry an
amber "Also on…" note for everyone until one comes off; finished jams don't show it. Same title by
another artist is a different songbook entry, so it doesn't count. Planned sets with no jam aren't
checked, and nothing sends a notice. The sheet works it out from `song_id` on each set song.

