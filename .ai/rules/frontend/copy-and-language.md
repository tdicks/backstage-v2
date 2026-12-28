# Copy and Language

Anything a person reads uses the words people use about a paper sign-up sheet. "Slot" is fine as
the name for a place on a song; actions use natural verbs. Code, data and API names may stay
technical; screens, notifications and error messages may not.

| Say | Not |
| --- | --- |
| Sign up / put your name down | Take slot |
| Ask to join | Request slot |
| Your name's down | Slot assigned |
| Take your name off ("Removed you from bass on Valerie") | Release slot |
| Ask to swap | Propose transfer |
| Free slot / a gap | Unassigned slot |
| Anyone can take it | Claimable |
| Sign-ups open / sign-ups closed; Close / Open sign-ups | Taking names / not taking names |
| Jams (the place); a jam's sheet (its sign-ups) | Sheets; session page |
| Finished | Session closed |
| Jam | Session |
| Songbook | Jam Standards catalog |
| I know this song on: / Who knows this song | Capability; who can play it |
| Delete (sets and songs) / Remove (parts and names), both with Undo | Rub out; take it off |
| Collaborator: "+ Add a collaborator", "Stop collaborating" | Helper; run it with someone |
| Schedule (for a jam) / Unschedule | Put it on / take it off the jam |
| Notifications | Since you last looked |
| Cancel (the safe choice) | Keep it |
| Going / not going / checked in | Attendance / coming (for your answer) / sign-in |

## Style
- Short, direct, friendly. No promotional or technical wording.
- Fewer words: a button beats a link sentence, and don't repeat what the screen already shows
  ("End set", not "End Tom's set here" under a header that names the set).
- Labels over helper text; add helper text only when it removes real confusion.
- Tell people what happened in their terms: "Sam got there first", "Saved", "Couldn't save your
  name on Valerie".
- Name the thing instead of "it": "this set", "this song", or just "this" when space is short
  ("Nobody knows this song yet", "Only the people on this set see this until scheduled"). Asked for in
  issue #3, 2026-12-21, and swept again 2026-12-28 ("Nobody playing yet", "Ask Sam for the part",
  "Take this set off Friday jam?", "runs the set"). Keep "it" only where it can't be misread, such
  as "the link … tap it" in emails. This applies to all future language, everywhere (agreed
  2026-12-28); it's item 10 of the Design check.
- Who runs a set is one sentence with bold names: "**Your set**, with **Jo** and **Sam**",
  "**Priya**'s set, with **you**, **Jo**, **Sam** and 4 more" (you first; after three, "N more", which
  opens the rest on the sheet). Tapping a name removes nobody; removing a collaborator is under the set's options (the cog).
- Settings (agreed 2026-12-27): a row's heading never changes; only its value does. The heading is a
  fixed question or noun ("Who can see this set?", "Which jam is this set for?", "Sign-ups",
  "Venue"); the value says what's set, in a word or two ("Only the people on this set", "Not scheduled
  yet", "Open"/"Closed", "Shown"/"Hidden", "None"). Explanations belong inside the opened row, if anywhere.
- Controls are declarative: "Not played", "Not here", "Not going". No conversational phrasing such
  as "after all".
- Say "Not scheduled yet" for a planned set, not "Not on a jam yet".
- Leave out what someone hasn't filled in on their card or row, rather than saying they haven't.
- Abilities keys in the API use the same verbs in snake_case (`sign_up`, `take_name_off`).
