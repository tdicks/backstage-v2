# Screens: a jam's sheet and its sets

Jams, sets and parts as they show on a jam, a set's page and the cards for them. Before the night; the night itself is in `live.md`. The look and shared building blocks (Slot, Person chip, Status) are in `../design-system.md`.

Contents: Jam header · Sets and songs heading · Jam card · Jam card facts · Set card facts · Asking to swap · Taking a part that clashes · Starting and running a set · Sets · Going and coming.

## Jam header

On a laptop (agreed 2026-12-29, board F of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu), a jam
that isn't on tonight is two columns: on the left ‹ Jams, the title, the details card, "Find a set
or a song", the filters as a list under "Show" (`FilterPills isListOnWide`) and a full-width amber
"+ Start a new set" in place of the corner + and the dashed button; on the right "Sets and songs",
level with the title, and the sets. On the night the Now strip layout stays as it was. Phones are
unchanged (one list, with `order` keeping the jam, the heading, search and filters, then the sets).

Jam header (agreed 2026-12-22, mock-up https://claude.ai/artifact/1Qs8VMduVWB3BLf6fEeNTe, "not an
ePOS handheld"): the jam's name is the page's h1 on the desk, with a small dot and words for where
it stands ("Sign-ups open", "Sign-ups closed", "On now", "Finished"), no box. The dot and words
come from `lib/status.tsx` (`jamStatus`, `setStatus`, `StatusDot`) everywhere they show (the jam
header, Home's next jam card, a set's page), in mid tones that read the same on desk and paper
(amber-400 open, emerald-500 on now, slate-400 closed, finished or planned; 2026-12-23). Under it one slim paper
box: the facts a line each with their icons, as on the jam and set cards (agreed 2026-12-23, mock-up
https://claude.ai/artifact/MePkVYTZ7VFDrR3sVBGJN2): calendar "**Fri 15 Jan** · 8pm · in 4 days" (on the
night a clock, "**Tonight** · started 8pm"), pin "The Crown", person "Hosted by **Sam**", with the ⌄
at the right. Tapping them opens the details, always starting closed; the pin line gains the address.
Then the description, then "Are you going?". The details hold Maps · Calendar (an .ics from `/api/v1/jams/{id}/calendar`) · Share (the phone's share
sheet, else "Link copied"). The host and admins change a jam like a set (agreed 2026-12-24, mock-up
https://claude.ai/artifact/UKBeCgWyQpRNEkRPwLrbUk): a cog beside the ⌄ (`JamOptions`) opens rows one
at a time, Name and description · When · Venue (each with Cancel/Save, or one tap for a venue, all
with Undo) · Sign-ups (a switch, Undo) · Delete jam (small word at the foot, type-the-name
Confirmation). The rows take the place of "Are you going?" while open. Nothing is changed in place:
the name and description are plain text, and no picker opens until its field is tapped. A start time
not set yet is offered as 6pm, here and when adding a jam. "Are you going?" is the one bold thing
until it's answered (Going filled, Not going plain, a few faces and "14 going"); answered, it folds
to one line, "✓ Going · (faces) 14 going", with a small Change. Saying Going then offers
"Arriving around · optional" once, as chips: The start, then each half hour to the end (agreed
2026-12-24, mock-up https://claude.ai/artifact/GkwBSewUt8wiMoF7qqgD9G); picked, the line reads "✓ Going ·
from about 9pm", and Change shows the chips again. Not going forgets the time. On the night it becomes "Are you
here?". Filter pills on the desk, the same `FilterPills` as Sets (agreed 2026-12-24), "All sets · You're
on · Parts you play · Open parts" with counts (the last two only while taking names), live in the
address as `?show=` (`yours`, `mine`, `open`). A filter opens every set it keeps and shows only the
songs it keeps: You're on your songs (all of them on a set you run with none of yours), Parts you
play songs with an open part you play (from You › About you (What you play), with "Showing drums and keys, the
parts you play. Change" under the pills, or a "What do you play?" box with Choose your parts if you
haven't said), Open parts songs with any open part. The facts line still counts all the set's songs.
Pill rows are `relative` so the screen-reader text in their counts can't widen a phone's page.
From three sets up a "Find a set or a song" box (`SearchBox`, the same as Sets) sits above the
pills: a set's name or who runs it finds the whole set; a song's title or artist opens its set with
only the matching songs. It works within the chosen filter and isn't kept in the address. Jams imported from v1 have no venue
or start time and show the date only until an admin adds them.

Adding a jam (admins only, agreed 2026-12-18): "+ New jam" after the last month opens a card in place
(name, date, starts, venue, about). Nothing is saved, and nobody hears, until "Add jam" (faded until
there's a date; "Members hear about it once it's added."), then "Added Friday jam" with Undo; Cancel
drops it (agreed 2026-12-21, mock-up https://claude.ai/artifact/VHtGR2o3RzzvK8jkZZtspm). The name
defaults to the weekday ("Friday jam") and the admin hosts. No field takes the focus by itself. Venues are a
saved list (name and address) picked as one-tap chips; "+ New venue" asks for "Address, for the map".
The details show the venue with Maps, a plain Google Maps search link (no key, nothing loaded
until tapped). After that it's changed under the jam's cog.

## Sets and songs heading (agreed 2026-12-29, mock-up https://claude.ai/artifact/5ePejczAdDEfyiHikhQsWj)
- A desk heading (`DeskHeading`, h2) "Sets and songs" sits between the jam's box and the search field,
  always: before, on and after the night, and with no sets yet. No count beside it ("All sets 3"
  under it gives the number). Set names under it are h3, their songs h4.
- On a set's own page, "Songs" is the same desk heading (h2, with "2 songs · 5 open parts" on its
  right), under the set's name (h1) and over its songs (h3).

## Jam card (agreed 2026-12-23, mock-up https://claude.ai/artifact/6uvdciSdwxvmSQBreMxbVY)
- One `JamCard` for a jam coming up or on now, on Jams and Home. The name (no icon, › beside it),
  then one line each: status (`StatusFact`), calendar = when ("in 3 days" in grey, "Tonight · started
  8pm" on the night), pin = where (left out with no venue), list = sets ("4 sets"; the featured sets follow on their own
  gold-star line, see Jam card facts).
- Three parts, the same on Jams and Home (agreed 2026-12-24, mock-up
  https://claude.ai/artifact/JWv47dve8rUuyWF28mYwFs): the jam ›, then the going line (`GoingLine`:
  "Are you going?" with Going filled, or "✓ Going · faces · 4 going · Change"), then "You’re on 3
  songs ⌄". The drawer unfolds in place: a group per set in running order (the name, then "Jo’s set · 1st up" or
  "your set" in grey on the line under it), your songs (plain, not bold) under a blue rule, a faint line between songs, with your parts as blue
  tags stacked at the top right of each (mock-up https://claude.ai/artifact/NBVYsgza8gfLACki3CDkDi), then "Show on jam
  page ›" to the sheet on your songs. One card's drawer open at a time on Jams. On the night Home
  puts I'm here in `children`, in place of going. Finished jams keep one row, "You’re on 4 songs ›".
- The server sends `going` and `your_sets` on each jam still to come (`App\Support\JamCards`).
- Lists of people unfold in place (agreed 2026-12-28, mock-ups https://claude.ai/artifact/PrKKroM6F977Xfk9xULkK8
  and https://claude.ai/artifact/XbaLSQaLkRvmsBgQqEHyU5): the faces and count are one button with a
  ⌄ ("13 going ⌄"), never a tray. Unfolded (`PeopleUnfold`): two columns, you first ("You"), then
  A–Z, at most ten names, each opening their card (former members plain). Past ten, "All 13 going ›"
  in ink opens **Who’s going** (`/jams/$jamId/going`): you first then A–Z, a row each with face,
  name, the parts they play under it and "from about 9pm" on the right; pills Everyone then each
  part by how many going play it, one at a time, kept in the address. Not going and Maybe aren't
  listed. `going.people` sends ten of the others (you left out) with their times; the page fetches
  everyone (`api.v1.jams.going`). Sets get the same pattern: Home's parts card has the faces and
  "Sofie, Tess and 2 others ⌄" as their own button under the set's link, and Parts you could play
  names ten at most; past ten, "All 22 playing ›" opens **Who’s playing** (`/sets/$setId/playing`,
  `api.v1.sets.playing`), with the set's name › under the title. Whoever runs the set first ("Runs
  the set"), then you, then A–Z, each with "Drums on 3 songs · Vocals on 1" ("Collaborator" for
  helpers); pills are the set's own parts. A set with nobody says "Nobody playing yet".
- The card stays paper on the night; green is for the live tray. Finished jams keep their short rows.

## Jam card facts (agreed 2026-12-29)
- One fact per line, each with its icon: status, date and time, venue, "4 sets", then the featured
  sets' names after a gold star (left out when none). No count of free parts: Sign-ups open already
  says the jam wants names, and Parts you could play lists the gaps that fit you.

## Set card facts (agreed 2026-12-23, mock-up https://claude.ai/artifact/4XYPc9jiUGWBdyZz38ddng)
- Under a set's name, `Fact` lines: ticket = its jam ("Not scheduled yet · 6 songs" while planned),
  calendar = when ("Tonight · 2nd up" for the host and admins only, 2027-01-01, "On now" in green, the jam's date), person = who runs it
  (people when there are collaborators; `WhoRuns` carries the icon).
- On Sets and a set's own page all three show; on a jam's sheet only who runs it. Short rows
  (Everyone's, Past) keep plain words with no icons.

## Asking to swap

Interested in a part (agreed 2026-12-21, mock-up refreshed 2027-01-01): a member can say "I'm
interested" in any part that isn't theirs while the set takes names (a planned set: if they could
sign up to it). Everyone sees it: notes say "2 interested" in grey, or "You're interested" in your
blue (`Slot` `interest`). The free-part line reads I'm interested · Take it (no Cancel: design-system.md), with "Sam is
interested" under the heading; once you are, it reads "You're interested in drums" with "Not
interested now" · Take it. The taken-part line adds I'm interested before "Ask Priya for vocals"
and names who else is. Both have Undo. Nothing changes hands and the slot's version stays put.
Taking the part clears your interest; the person on a part is never listed as interested in it.
When a part with interest comes free (every freeing path calls `Slot::freed`), everyone interested hears on their phone at once, past the Undo and only if it's still free (`Notices::cameFree`, group Asks); no head start. While free, it sits in Home's Requests as a `free-part` item: "Drums on Valerie is free. You said you might play it." ("is still free" when it was already free when you said so: `came_free_at` is null until `Slot::freed`) with Take it / Not interested now (not counted in the Requests number or the Home badge). Whoever takes a free part (sign-up, put on, yes to an ask) settles their own interest, and the others get "Sam took drums on Valerie" (`Notices::partTaken`), keeping their interest. Reminders (`interest:nudge`, `NudgeInterested`, daily at 12:17 London; user decision 2026-12-31): phone only, "Keys on Valerie is still free". None until 2 weeks before the jam; the first once the part has been free a day since the interest; a second from 3 days before (on a later day) if still free and still interested; then none. Planned sets get none, so only a set on a jam says "You'll hear if it's still free nearer the jam." Interest lasts for that song at that jam: it goes when the set is taken off its jam and when the jam finishes (at the finish and in the 04:17 run); a played or skipped song's interest is ignored (Home, came-free notices, reminders). A planned set stays in view for anyone interested in one of its parts, in the Sets list and on its page (slot_interests; `ShowInterest`). Runners and collaborators (option 4, agreed 2027-01-01): on a free part, "Who's playing?" keeps **Me** one tap and adds an outlined **I'm interested in drums** at the foot, under the name field (hidden while typing a name, when the guest write-in shows there; **Not interested now** once you are). In Suggestions, anyone interested in the free part comes first with a blue **Interested** tag (`QuickPicks`, `is_interested`; reason "Might play drums" if nothing better).

Taking a free part (user decision 2027-01-01): on the sheet, tapping a free note opens a line
under the song, "Drums on Valerie is free", with Take it (and I'm interested); no Cancel, tapping the note again closes it. Two taps, as when you run your
own set. Taking your name off is two taps too: your note opens "You're on bass for Valerie" with
Cancel and Take my name off (then Undo, as before). Lists of open parts on Home and Parts you could play are
two taps too (user decision 2027-01-01, mock-up https://claude.ai/artifact/4hYvuuv5mUx2PDwWZVzxum):
a free note opens the same `TakePartLine` under its song, with I'm interested (`InterestToggle`,
written through Home's writes) · Take it; one tray at a time, the note changes where it is. The
Sets page laptop cards do the same, and your own note there opens Cancel · Take my name off
(`LeavePartLine`).

Asking to swap (agreed 2026-12-19): tapping someone else's note opens a line under the song, "Ask
Jo for bass" ("Ask Jo for a part" with one button per part when they hold several). One part per
ask, no message. A small amber clock shows on their note for you and for the set's runners (they
need to know their set might change); the runners' line under the part says "Sam asked Jo for
this." When you can't ask (a guest's name, a clash), the line says why instead. The holder's own
note turns amber, "Sam asked for this" ("Sam & Alex", "Sam +2"), with "Let Sam have bass" for each
person asking and "Keep bass"; the holder chooses. All of it has Undo, including taking the part back.
Asks last until the set is played; closing sign-ups stops new asks but not answers. No trades
("my guitar for your bass") for now.

"Who's playing?" on a set you run (agreed 2026-12-19): tapping a free part opens a line with "Me"
first, then up to four quick picks, each with a few words on why ("Played it in March", "On bass in
your last set", "Plays bass"; not-going last, faded), then "Type a name" (members, with whether
they're going) and "+ Write in “x” as a guest" (straight on, this jam only). Tapping a member offers
"Ask Jo" (plain, left) or "Put Jo on" (filled, right; user decision 2027-01-01; already agreed in person; straight on). You can ask several people for one
part: it shows "Asked Jo & Priya" ("Asked Jo +2" for more) and is held; the first "I'm in" gets it and
the other asks go. Tapping a held part: "+ Ask someone else too", "Stop asking Jo", "Remove bass".
Tapping a part someone's on: "Take Jo off" (part stays, free), "Swap for someone else" (ask: Jo stays
on until they say yes; or put on), "Remove". Asks stay until answered or withdrawn. Quick-pick order
lives in `app/Support/Sheet/QuickPicks.php` and is an experiment.

## Taking a part that clashes

**Taking a part that clashes** (agreed 2026-12-20, built; mock-up
https://claude.ai/artifact/42rVn6CRVFarxRHZvggDpW). Clashes are fixed pairs and only count on the
same song, so there's never a choice of what to drop: exactly the parts that clash with the new one
go, the rest stay. A free part that clashes with yours (`abilities.swap_to`, `would_free`) opens a
line: "You're on **lead guitar and keys** for this song. Taking drums will free up those parts for
someone else." / "You'd keep vocals." **[Swap to drums]** [Keep my parts]. Say "Swap to", never
"Take": taking implies "as well". One write does both (`sign-up` with `swap`); the toast "You're on
drums · lead guitar and keys are free" offers Undo (`swap-back`), which gives back what's still free
and says what it couldn't ("Couldn't give back lead guitar (Jo has it)").
- Running a set yourself doesn't skip the rule: when a part clashes with yours, "Who's playing
  drums?" offers **Swap to drums** where "Me" would be, opening the same swap line.
- Running a set: people on a clashing part still show in quick picks ("On lead guitar", tag
  "Frees lead guitar"); "Put Jo on" moves them with no ask. Jo gets one notice: "Priya moved you
  from lead guitar to drums on Superstition"; Undo takes it back.
- Asks and swaps say it upfront (Home: "Taking it will free up your keys on that song."; asking for
  a part: "If Jo says yes, you'll come off it") and the parts come off on yes.
- Whoever runs the set is told what a swap freed, in the sign-up notice ("Sam swapped to drums on
  Superstition, so lead guitar and keys are free"), unless they did it themselves.
- Admins in the app follow the same rules; the back office can override (see back-office-filament.md).

Someone got there first: the slot shows the other person straight away and the toast says so in
words ("Sam got there first").

Jams place: one list in three groups: On now (dark emerald card), Coming up (soonest first, under a
heading a month: "December" this year, "January 2027" otherwise, and the cards' dates then leave the
year out; `byMonth` in lib/dates.ts, agreed 2026-12-24, mock-up https://claude.ai/artifact/Ti1NWXMZzCX4wht5XZYAJi),
Finished (latest first, five shown, then a plain "N more" at the foot of the card that opens the
rest in place and stays open via `?finished=all`). Each finished row stacks the name over
"Mon 21 Dec · 11 songs · you played 9", with only your figure in sky; "you were on 13" where
nothing was marked played; earlier years get a small heading and their own card, and their dates
drop the year. Each coming card says what's in it for you in sky
("You're on 4 songs · Going"). A jam's sheet opens with its header (below), filter pills when there's more than one set, then the
sets in running order. No row of set names (dropped 2026-12-24): with three or more sets every set
starts folded to its card, so the cards are the list; with one or two they start open. Tapping a
set's name (or, folded, anywhere on its card) opens or folds it, with a ⌄ beside the name. On the
day the set on now starts open and played or skipped ones start folded. Mock-up
https://claude.ai/artifact/RFv6Luvqtpj9WWy8VUNAAj.

## Starting and running a set

Starting and running a set (agreed 2026-12-19): "+ Start a new set" at the end of the sheet puts a
blank set there (`NewSetCard`), the name line ready to type with "{Name}'s set" suggested and "Only you
see this until you start it". Nothing is saved until "Start set" or Enter, then "Started …" with
Undo; Cancel, Escape, or tapping away with nothing written drops it (agreed 2026-12-21). "+ Plan a
set" on Sets works the same with "Plan set". Renaming it later is under the cog on its page. Under the songs: "+ Add a song" (search the
songbook, or "+ Add “x” to the songbook" with "Artist"; typing both, "Megadeth - Symphony of
Destruction", finds the song either way round, or starts the new song split into the two fields, using
the songbook's known artists to tell which half is which: `SongSearch::writtenAs`; under the songbook matches, a "From Deezer" group with the purple `deezer` "D" mark, rows "title · artist" over "album · m:ss", one tap adds; "Artist" shows artist chips, Deezer ones marked), and nothing else at the bottom. The cog (`Cog6ToothIcon`, "Set options") sits at the right of the line with who runs the set (so a
long set needn't be scrolled; agreed 2026-12-21, cog 2026-12-23)
and opens its rows on the set's page (see "The set itself is changed only on its page" below; agreed 2026-12-20: the set's controls aren't on show all the time). The
description (max 200) sits under who runs the set for everyone as plain text; it is written in Options
(see below), saved with Save, emptied it goes. A song's note (max 120) shows as
"NOTE In A minor" under its title; the people running the set write it on a line that replaces it
while the song's line is open, saved on leaving it. Song order (`ReorderSongs`, in its Options row)
is one line per song: a ≡ grip to drag (pointer events, no library) and ↑ ↓ buttons. Each move saves
the whole order at once (`PUT sets/{set}/song-order`); played or skipped songs say "Played, stays
here" and don't move, nor can others pass them. Undo sends the earlier order back with `undo`. Rows slide to their new places and the song moved glows briefly (`useSlideIntoPlace` in lib/motion, agreed 2026-12-24; still for reduced motion); the running order's Reorder does the same. Who runs the set is a sentence (`WhoRuns`, agreed 2026-12-21, issue #3,
mock-up https://claude.ai/artifact/1y4fD6Dp5hB5dHNt47wWzh): "**Your set**, with **Jo** and **Sam**" or
"**Priya**'s set, with **you**, **Jo**, **Sam** and 4 more", names bold, you first in `you-ink`; past
three collaborators the rest fold into "N more", a button on the sheet and plain text on the Sets page
(the card there is a link). Tapping someone's note opens its tray, whose heading names them as a link to their card; Who's here chips open cards too (except at the door for check-in, and former members). Tapping a song's title opens its line: Lyrics ↗ and Tab ↗ for everyone as a plain first row
with Close; for the people running the set, small underlined tool words underneath (`ToolWord`):
"✓ Played", "+ Add a part", "− Remove a part" (picks which part, with who's on it) and "Delete
song" (moving songs is Song order in Options). On a set you run, tapping a free slot opens "Who's playing {part}?" with only
Me, a name, or Cancel; tapping a held one opens "{Name}'s on {part}" (take off, swap; removing the part itself is only
"− Remove a part", agreed 2026-12-24). Every delete or remove
offers Undo; nothing asks first.

## Sets
**Feature sets** (agreed 2026-12-21, mock-up https://claude.ai/artifact/5wLTnMYK5sduCoFtFSm1US): the
jam's host or an admin features a set from its Options ("★ Feature this set" / "Stop featuring",
with Undo; the Featured switch in Options, see below). A featured set shows first in the jam's list of sets,
with a gold edge (`ring-feature` and a 5px `bg-feature` band on the left)
and "★ Featured" above its name; the running order, and so "3rd up", stays as it is, because
featured sets are usually played mid-evening when most people are there. The same edge and label on
the Sets page; "4 sets, featuring Soul corner and Big band night" on the sets line of the jam card
(`JamCard`), on Jams and in Home's "Next jam". Planned sets can't be featured. The owner gets the usual
"(host) changed" notice. In the back office it's the "Featured" toggle on a set.


Agreed 2026-12-21, mock-up https://claude.ai/artifact/XSSBrLWu9SbbN2Cc115CuP; it was My sets
(https://claude.ai/artifact/WLf6bbf2xn4JkXeZrCSueA), and `/my-sets` redirects. A search box ("Find a
set or a song": set names, songs, who runs it) and filter chips, kept in `?filter=` (`GET sets`):
- **Yours** (default): sets you run, help with or play in. Tonight (yours first, then ones you play
  in, in running order, with "2nd up" or "on now"), Coming up (soonest first, by month as on Jams,
  then by jam: "Fri 8 Jan · Friday jam" with its sets under it, whose cards leave the jam out), then Planned · not on
  a jam yet, then "+ Plan a set".
- **Planned** (with a count): just your planned sets.
- **Everyone's**: every set tonight and coming up, then your planned ones; nobody else's planned sets.
- **Past**: every set at an earlier jam, one to a line ("Fri 14 Nov · 4 of 6 played"), latest 50.

A set's card on Sets is the jam page's folded card (`components/SetCard`, agreed 2026-12-24,
mock-up https://claude.ai/artifact/M2UvNXQNBspxXMBLbvefUr): the name with › (the whole card opens
the set's page), who runs it, the description (two lines), "Not scheduled yet" for a planned set,
"2 songs · 1 open part" (or "2nd up" / "On now" tonight, or "Sign-ups closed"), then "✓ You're on 1
song". No song rows: the set's page has them, one tap away. Searching (agreed 2026-12-24, mock-up https://claude.ai/artifact/6xwCC4Ztpf29AAZaV2yPkG) shows
"Sets", found by name or who runs them ("Jo’s set · Fri 8 Jan · Friday jam"), then "Songs", a row per
song on a set ("Soul Man · Sam & Dave", "On Funk hour · Friday jam, Fri 8 Jan · ✓ You: bass" or "1 open
part"), the match tinted amber, past matches last and faded. Empty sections are left out; "“soul”
in the Songbook ›" is always last (`features/sets/SearchResults`). Every set opens its own page,
scheduled or planned (agreed 2026-12-23); the jam's name there goes to the jam.

Every set has its own page, `/sets/{id}`, planned or on a jam (Sets at the centre, agreed
2026-12-23, mock-up https://claude.ai/artifact/QuhjbjbvMeY9CQnKbpeTPa). It is `SetOnSheet` with
`layout="page"`: the name is the h1 on the desk (plain text: it's changed in Options) with the status
dot under it, then a paper box with where it sits ("Friday jam · Wed 30 Dec · 2nd up", the place for the host and admins only since 2027-01-01, the jam's name
linking to it; or "Planned · not on a jam yet"), the cog, what it's about and who runs it. Under
that a "Songs" desk heading ("3 songs · 2 free") over a card of its songs. A set on a jam is read
from that jam's sheet (`jamQueryOptions`, inside `LiveSheetProvider`), so changes show on both and
arrive live; a planned set reads its own one-set sheet, with a lock line saying who can see it
("Only you and Jo can see this set until scheduled", counting people asked) and "Schedule for a
jam" (in Options). Scheduling or unscheduling stays on the page, with Undo. On a jam each set has "Manage set ›"
(sets you can change, or the host or an admin can) or "View set ›" (agreed 2026-12-23), the last row
of the open set after its songs (changed 2026-12-29), opening its page with "‹ Friday jam" to come back.

The set itself is changed only on its page (agreed 2026-12-23, controls mock-up
https://claude.ai/artifact/JrJg2t5UEzLRdpyCDCzhnK): on a jam a set's card is about who plays what,
with no options, renaming, description writing or "+ Add a song". The jam's host and admins get a
cog on someone else's set there for choosing who plays, and nothing else (see
permissions-and-abilities.md). "+ Start a new set" on a jam asks
for the name, then opens the new set's page. On the page the cog opens rows in the calmer style
(`OptionRow`: how things are in bold, a quiet detail, › to open what changes it; one row open at a
time). A change keeps the cog and its open row as they are, so several changes can be made in a
row; the page keeps that state (`optionsState`), so it survives scheduling and unscheduling. The rows,
in order:

- "Name and description" (collaborators: "Description"): a Name field (owner, host, admin; max 80)
  and a Description box (max 200, "N left"), then Cancel and a filled Save at the right (agreed
  2026-12-23, mock-up https://claude.ai/artifact/VoQvSpmUSutXTr2hwW93r6). Nothing saves until Save
  (greyed until something changes), which sends both, folds the row and says "Saved X" with Undo.
  What's typed is kept while the row or the cog is closed (the row says "Not saved yet"); Cancel
  puts back what was saved. If someone else saves them meanwhile: "Jo just saved a change to this.
  Keep yours / Use Jo's". The page's title and description are plain text.
- "Sign-ups" and, for the host or an admin, "Featured": sliding switches in their row (green
  `bg-others` when on, no word on them, so they can't pass for Save), each with Undo. Every on/off
  setting uses the one `Switch` component (`components/Switch.tsx`), the Notifications settings too.
- "Song order": opens in its row, one line a song with ≡ to drag and ↑ ↓, each move saved with
  "Moved X up" and Undo putting back the order from when the row opened; no Done.
- "Run by": add/remove a collaborator, "Hand over to…" for the owner or the host/admin:
  collaborators first then "Find someone", then "Hand Soul corner to Jo? You stay on as a
  collaborator." with a filled "Hand over" and Cancel, then "Jo runs Soul corner now" with Undo
  (mock-up https://claude.ai/artifact/SNbh5E2kHxocPqp8MfBKFk); Stop collaborating.
- "Which jam is this set for? · Friday jam · 2nd up of 6 · unschedule" (the place for the host and admins only, 2027-01-01) (or "Which jam is this set for? · Not scheduled yet", opening
  the upcoming jams). On a scheduled set the row lists the other jams coming up under "Move to
  another jam" (user decision 2027-01-02; names on parts go with it), then "Or take this set off…
  Unschedule". Both lists are `JamChoices` (mock-up https://claude.ai/artifact/NCZtM4cFBWAbqSxtDEaTDm,
  option A): the action is said once, each jam is a plain row with ›, and tapping one opens a
  confirm line with Cancel and one button (Move or Schedule).
  Whoever runs the set, the jam's host or an admin (the owner is told) can unschedule until anything on it has
  been played or skipped; after that the row stays and says "Stays on: songs on it have been played"
  rather than vanishing (agreed 2026-12-24).
- "Played" on a finished jam.
- "Delete set", a small grey word under the rows: the page goes back where it was opened from (or
  the jam, or Sets), and Undo brings the set back and opens its page again.

For the jam's host or an admin on someone else's set (agreed 2026-12-24, mock-up
https://claude.ai/artifact/A2FE4fkvgYhFzt5zhPg6k9) an amber "🛡 Edit" sits at the top right of the
page, in the ‹ Sets row where the + sits on other pages. Until it's tapped the page looks as it does
to anyone else, with no cog. Editing unlocks the whole set, songs included, so both boxes get the
amber edge and the top one the bar "Editing Priya Shah's set as admin" (or "as host"); the button
becomes a filled "Done", which ends editing and closes the cog. The cog then appears for the set's
settings only, as for the people running a set; it is never the way into editing. No "who gets told"
wording. Sets on a jam's sheet are always shown as anyone sees them.

A pair of buttons (agreed 2026-12-23): a plain-word Cancel, then the filled button, both at the
right, like a dialog box (Save, Hand over, the new set's name, the type-to-confirm box).

On a card (agreed 2026-12-21, mock-up https://claude.ai/artifact/4Wmxc9sFNq58Biu6ZAC2Pn) each song
row is a toggle (›) that opens its notes underneath (`SongParts`, reading the jam's sheet or the
planned set's page, through `SongOnSheet` with `isTitleHidden`), and they work as on the sheet:
sign up, take your name off with Undo, Swap, and Me / Ask for the people running it. Several can be
open. Tapping anywhere else on the card opens the set (the name is the link for keyboards). A song
with no parts says "No parts yet. Open the set to add some." Past sets stay one-line links for now.
Aim (agreed 2026-12-21): a set works the same wherever it shows, scheduled or not, with only the
controls scheduling affects differing; set tools may come to the card later, so keep them shared
rather than copied.

## Going and coming (agreed 2026-12-28)

Other people who aren't there are "not going" before the jam and "not coming" from when check-in
opens (an hour before) until it finishes, the moment "Are you going?" becomes "Are you here?";
everyone sees the same word at the same moment (`goingWord(sheet)` in `features/sheet/tonight.ts`,
mock-up https://claude.ai/artifact/FyPpFnj3j6HqF1TA3TA87j). It covers the running order heading, a
set's tags, the owner tag, the box of what a set needs, a song's line, a slot's "Not going" and Who's
here ("Coming, not here yet", and "Coming" / "Not coming" in Check someone in). Your own answer is
always "Going" / "Not going". Sets are "To play", never "still to come": "come" is only about people.
