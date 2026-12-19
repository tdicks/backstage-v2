# Songbook

One shared, crowdsourced songbook. Every set song points at a songbook Song. There are no per-set
copies of songs.

## Adding a song
Lookup order when someone writes a song on the sheet:
1. The songbook, standards first.
2. Songs found online (Deezer).
3. "Write in": adds a new Song to the songbook for everyone.

A new song's parts start as the defaults (vocals, lead guitar, bass, drums); whoever runs a set
changes them on the sheet, and the song's usual parts are what a set starts from next time.
Suggesting parts with AI is a later idea that needs dependency approval. Every song links out to a
plain lyrics search (Genius) and tab search (Songsterr), built from title and artist with no key.

A person with an account can add songs. The person who added a song and admins can edit it. Admins
merge duplicates; a merge re-points every set song and "I can play this" to the surviving Song.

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
"Standard" is a flag on a Song with its usual parts. Anyone with an account can suggest a song as
a standard; this is the only songbook step an admin approves.
