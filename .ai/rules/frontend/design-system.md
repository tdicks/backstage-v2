# Design System

## Design check (agreed 2026-12-27)
This file is long; these are the rules most often missed. Go through every item, naming each
element on the screen by its job and the style it uses, at two points: the mock-up, and a
screenshot of the built screen in the app before pushing. Report anything that doesn't match
rather than letting it through quietly.

1. **Text styles by job** (Text styles): a card's name (set, jam, section) is `text-heading`; rows,
   sentences and buttons `text-body`; the grey line under a bold line `text-detail`; badges `text-tag`.
   A card's name in body text is a miss, even if it's bold.
2. **One filled button per card, always amber** (Filled buttons and spacing); the rest are plain words.
3. **Colours mean things**: green okay or someone else's, amber act on it, blue you, red a problem,
   purple a hint, navy live with a still red on-air dot. Never a colour for decoration.
4. **Arrows** (Arrows): ⌄ unfolds in place and turns up when open; › opens another page; ↗ leaves
   Backstage.
5. **Names are links** to the person's card (ink, 2px dotted link-blue underline); tapping a name
   never does anything else (check in, remove, pick).
6. **No modals**; Undo instead of "Are you sure?". Full-screen layers are only the Run sheet and
   Search everything.
7. **Spacing** in 8px steps for layout, 4px for small pieces; tap targets 44px or more.
8. **Shared building blocks**: reuse the component for the concept (song row, person chip, tray,
   option row) rather than drawing it again.
9. **Copy** (`copy-and-language.md`): a setting's heading never changes, only its value; values are a
   word or two; controls are declarative ("Not played"); "Delete" for sets and songs, "Remove" for
   parts and names; "Collaborator", never "helper"; leave out what someone hasn't filled in.
10. **Name the thing, never "it"** (agreed 2026-12-28, a standing rule for all new copy: screens,
   toasts, errors, server messages, back office and emails): "this set", "the part", "the jam",
   "the song", "the invite" ("Take this set off Friday jam?", "Ask Sam for the part", "Nobody
   playing yet"). Read every new line asking "what is 'it'?"; if the answer is a thing, write the
   thing. "It" stays only where nothing else could be meant, such as "the link … tap it".

## Colours mean things
Use the tokens, never raw colours, so meaning stays consistent.

| Token | Means | Example |
| --- | --- | --- |
| amber | Something you can or should act on | A free slot, sign-ups closed warning |
| sky | Specific to you | Your name on the sheet |
| emerald | Someone else's, or done | Another person's name; saved |
| dark emerald | Live jam | Live view header, "now playing" |
| purple | Worth knowing | A hint or tip; the example-sheet note |
| red | Error or a problem to resolve | A slot that can't work (person not going) |

New since you last looked: a small sky dot on the item.

## Shared building blocks
One component per concept, used everywhere the concept appears: **Slot**, **Jam card**, **Set card**, **Set
song row**, **Person chip**, **Status badge**, **Undo toast**, **Connection marker**,
**Confirmation** (irreversible actions only). A feed item, a sheet row and the live view all use
the same Slot. Extend a building block with a variant before creating a lookalike.

**Not an ePOS handheld** (principle, agreed 2026-12-22): a till full of buttons is fine for trained
staff, not for casual members who want to get something done with minimal fuss. Give each thing on
screen a weight that matches how often it's used: the main thing (a song's parts) is boldest; secondary
things (Lyrics · Tab · Play) are plain words with icons, no boxes; rarer tools (+ Add a part, − Remove a
part, Delete song) are small underlined words. Don't box everything at the same weight.

**Same everywhere** (principle, agreed 2026-12-22): people shouldn't have to find a particular
screen to do something a shared component already does. If you can do it on a set, you can do it
wherever that set shows: the jam, its own page, the Sets page and Home. The same goes for a song
on a sheet, in the songbook or on a set's page, and for "Next for you" on Home and in the Now strip.
- Add a new function to the shared component, not to one screen, so every place gets it. Where a
  place needs less, hide controls with a prop. Don't copy the component.
- A place shows only the controls that are relevant there. On a jam, a set is about who plays what:
  signing up, who plays, ask, swap and opening a song. Changing the set itself (songs, order, name,
  scheduling, delete) lives on the set's own page.
- Back links ("‹ …") follow where you came from. The link records its origin in history state, and
  the back link goes back a step, so scroll and filters come back too. With no origin (a shared
  link, a notification, a fresh open), the back link opens the thing's natural home instead.
- Search, filters and order live in the URL, so leaving a place and coming back restores them:
  Songbook `?tab=&q=&order=`, Sets `?filter=&q=`. The address follows every keystroke (`replace`) and only
  the lookup waits for typing to pause. Links into a page pass `state={cameFrom('Songbook')}` and the
  page uses `BackLink`. A list that loads its data calls `useRestoreScroll(isShowing)`, because the
  router restores scroll before the list has rendered.
- Test a shared behaviour in at least two of the places it appears.

Songbook list (calmer style, agreed 2026-12-23, mock-up https://claude.ai/artifact/HqTMqjzVVNR7UPAicuZxRG):
the chips choose which songs. Beside "212 songs", a small underlined "A–Z ▾" chooses the order: A–Z,
Artist, Top performed, Best known. It opens a paper row of the four choices in place; picking one
closes it. A–Z ignores a leading "The", "A" or "An"; Artist ignores "The" and then sorts by title.
Top performed breaks ties by the latest performance. Best known counts each person once; on Here
tonight it counts only the people there. A–Z gets one paper card per letter under a desk heading.
Artist gets one card per artist, headed "Amy Winehouse 2 songs", and the row drops the artist. The
counted orders use one card. Rows give the title (with a quiet "★ Standard"), the artist, then
"Performed 6 times · 7 know this", with the sorted-by figure in ink. Here tonight reads "9 here know
this · full band / needs drums" under "Counting the 11 people here.". Last, only when it applies,
comes "✓ You play bass and vocals" in your colour on its own line. The list has no part badges and
no faces: you say what you play on the song's page. A–Z and Artist get a light letter rail listing
only the letters present (`meta.letters`, with the page each starts on). Tapping a letter that
isn't loaded yet loads the pages up to it, then scrolls there.

Slot states: free (amber), you (sky), someone else (emerald), asked (dashed emerald, clock,
"Asked Jo": held while they decide), asked you (amber, "Priya asked you" with "I'm in" / "Not this
time"), sign-ups closed (dotted outline, lock, "Closed"), can't work (red, with the reason). Only people with
an account are asked; a guest's name is written straight in.

One person, several parts (changed 2026-12-20, mock-up https://claude.ai/artifact/PVkkmb9wBdfCiz8Cug2Piy):
**every part is its own note**, with the name on each. Combining them into one note ("Bass & Backing
vocals") was tried and dropped: long combinations spilled into the next note on a phone, it hid how
many parts you're down for, and it needed a pick-your-parts line to take your name off. Tapping one
of your notes takes your name off that part straight away, with Undo; tapping someone else's asks
for that part. Long part names hyphenate (`lang="en"`, `hyphens-auto`) rather than spill.
A part's short name (`short_name`, up to 10 characters: about one line of a note on a 375px phone)
shows on the notes; screen readers and every sentence (toasts, notices, "Who's
playing lead guitar?", What you play) use the full name. Write-ins and the back office match a
name against every part's name and short name.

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
"Ask Jo" or "Put Jo on" (already agreed in person; straight on). You can ask several people for one
part: it shows "Asked Jo & Priya" ("Asked Jo +2" for more) and is held; the first "I'm in" gets it and
the other asks go. Tapping a held part: "+ Ask someone else too", "Stop asking Jo", "Remove bass".
Tapping a part someone's on: "Take Jo off" (part stays, free), "Swap for someone else" (ask: Jo stays
on until they say yes; or put on), "Remove". Asks stay until answered or withdrawn. Quick-pick order
lives in `app/Support/Sheet/QuickPicks.php` and is an experiment.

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

Ticking songs off (agreed 2026-12-19, mock-up https://claude.ai/artifact/WQMopV6zEhkorh1ebMQiKJ):
lives in the song's line (tap the title), not on the row, because the live view will do most of the
ticking and the sheet is for corrections. Whoever can tick off (`tick_off`: the set's runners and
admins) gets "✓ Played" after Lyrics and Tab ("Not played" once played); either closes the
line with Undo. Everyone sees "✓ Played 21:40" by the title (wrapping under a long one) and the
slots fade a little. A round button pinned to each row was tried and dropped: it covered long titles.
The live view is the sheet itself (agreed 2026-12-19, mock-up
https://claude.ai/artifact/Pbw8L2V97nLwB9u63En5FA). On the day, one navy line sits under the jam's name (agreed 2026-12-25, mock-up
https://claude.ai/artifact/UN6eR8PUXTDUfLpAcF71xA, `TonightLine`): the set on now in bold over "2 of 4 ·
Priya's set next" (or "last set"), "You're up next" in blue when you're up, and "Run sheet ›" as amber
words for the host and admins (not a filled button since 2026-12-26, so "I'm here" stays the one), a quieter underlined "Running order ›" for everyone else. Before it goes
live it says "Tonight" over "Goes live at 19:00"; with nothing on, "Nothing on yet" over "Heavy hour up
first"; a free jam shows its name over "since 21:40". It's the same on every width, with no column beside
the sheet. Start now, Start a set, Free jam, who's on the song, Lyrics and Tab and the blue "You're on…"
box all moved into the run sheet. Skipped songs stay in view with their parts, on the sheet and in the running order's drop-down, marked Skipped: they can come back later (agreed 2026-12-25). Played songs keep their parts showing: nothing on the sheet moves or folds when the jam goes live (agreed 2026-12-25, mock-up https://claude.ai/artifact/94HE4SkZx2dSouFx6bUz8L). The sheet shows marks only while live (agreed 2026-12-25): NOW, ✓ Played and ON NOW, with no tick circles; songs are ticked off in the run sheet, and the drawer's ✓ Played word shows only when the jam isn't on. The line under the jam name reads "● On now · War Pigs ›", and tapping the song scrolls to it. 
Every move has Undo. "Run sheet ›" / "Running order ›" opens the view full screen (see the
Live pill below), and tapping a set there closes it and jumps to the set on the sheet (unfolding it
if it's folded). The calmer rows (agreed 2026-12-24, mock-up
https://claude.ai/artifact/MpR35mgR13UsaePdRurY7m): sections Now, To play, Played and Skipped
tonight; each row has its time column ("21:15" over "25 min", 24-hour, rounded up to 5 minutes, with
"aim 21:00" under it, amber when 10 min or more off; "Now" over "10 min left" on the set on now), the
set, its owner, one line of detail and one status. Detail for the host and admins: who's arriving or
how many songs, "15 min late for its aim", "2 lineup changes" ("Song 2 of 3 · Black Dog" on the set on
now); everyone else sees how many songs. Status, the most pressing first, for the host and admins:
an owner not here yet keeps the set's time and place, "Sam not here yet" in amber ("Sam hasn't
said" before check-in opens; maybe counts as going: the benefit of the doubt); an owner who said
they aren't going moves the set under its own desk heading "Not going · 1" ("Not coming · 1" once check-in opens), below To play, with
no time and no ↑ ↓, the owner's name in red and "Sam Reid not going" in red (full names, as for
everyone missing; agreed 2026-12-28, mock-ups https://claude.ai/artifact/8w5KLXQj8iJx1UwpwKZj1g and
https://claude.ai/artifact/V3R37d3XzyoimJNtSidoWW; members see these too), then "2 of 3 here",
"12 open parts", otherwise "Ready" in green. There is no ⋯ and no drop-down menu: a set's tools unfold in place (below). On wide screens the view is two
columns: what's on beside the running order. Once a jam has finished, admins find Not played at the foot of a played set's card instead. Estimated times come from the mock-up
https://claude.ai/artifact/GkwBSewUt8wiMoF7qqgD9G. The foot says "Finishes about
23:20" with "40 min to spare", or "20 min over" in amber plus, for the host, "Take a set or a few
songs off to finish by midnight." Nothing moves by itself. The host and admins aim a set from its drop-down in
the running order ("Aim at [time] Save · Stop aiming"), or any day from the set's Options ("Aimed
time"), both with Undo. Both pick the time in five-minute steps (`FiveMinuteTime`, agreed
2026-12-25): an hour list and a minutes list of 00, 05… 55, starting from the estimate or the aim
rounded to five minutes; a time box would ignore steps on an iPhone. Estimated times are for the host and admins only (`seesEstimates`, agreed 2026-12-24: sets move
around too much for members to go by them). They see a set card's place as "2nd up · about 21:15"
("… if we start on time" before the jam starts) and the blue box adds "· about 21:20" for their song.
Members see places and aimed times only: "2nd up · aim 21:00" on the card; in the running order no
time column at all (agreed 2026-12-25, more room for names: the sections already give the order),
with "2 songs · aim 21:00" as the set's detail and the drop-down under the name, no "Times are estimates" or "Finishes about", and "Sam" alone for what's up
first. Nothing on stage (agreed 2026-12-24, mock-up
https://claude.ai/artifact/TaBKTssy8u6qAnz9Qg55Vz): the jam goes live empty, and a set leaving the stage
(Finished, Off stage or Not tonight) clears it. The strip says "Nothing on yet" (or "Nothing on ·
Heavy hour played"), "Up first"/"Up next" and the set; whoever can move the jam on sees its songs,
length and readiness and an amber "Start Heavy hour →" (Undo clears the stage again); everyone else
sees "Sam · about 20:15", and the blue box counts the set's first song as next.
A free jam (agreed 2026-12-24, mock-up https://claude.ai/artifact/UGAjKUmUY9PWjQBZ3gMk9s): the host's
"Free jam" sits beside Start when nothing's on. While it's on, the strip shows its name ("Free jam"
unless renamed) and "since 21:40", nothing more; the host gets Start the next set →, Rename and End
free jam, each with Undo. It shows above the running order as Now, and the Live words use its name.
The run sheet (agreed 2026-12-25, mock-up https://claude.ai/artifact/UN6eR8PUXTDUfLpAcF71xA): the host's
place for running the night; the jam page stays the sign-up sheet. Hosts and admins (`arrange`) see it
titled "Run sheet"; everyone else sees the same place as "Running order", with no tools. At the top, the
set on now with all its songs: a tick circle each for whoever can tick off, NOW on the song on now with
its Lyrics · Tab · Play, who's on each song in plain words ("Dee drums · bass needed", "Bob lead guitar
(not in yet)", "bass: Jane not going" in red ("not coming" once check-in opens); words, not part notes, so nothing looks like it changes
who plays; gaps as amber tags after NEEDS, agreed 2026-12-25, mock-up https://claude.ai/artifact/T1pwMpPZexgYLnXNjDFQSH), and the box of what the rest of the set needs (since 2026-12-27 no "To call out" heading: one heading per group, "Open parts · 2", "Not going", "Not in yet"), laid out to read from the stage: the open parts by part, biggest gap first, "Every song" when it's all of them, then Not going (red) and Not in yet (grey), each person's parts on their own lines (the same box shows on a set still to come when it's unfolded, for the host's mic between sets; an unfolded set is outlined as a whole, header to call-out); under it one big amber "✓ War Pigs
played" for the song on now, with Undo. It's headed "On stage" (agreed 2026-12-25, mock-up
https://claude.ai/artifact/7kGF58kh2c7azCNBUEeEZg): a set stays on stage until the host says so, even with
every song ticked; then the big button reads "Finished". Its ⌄ unfolds Finished · Off stage · Not tonight ·
Sheet ›. Finished: the set counts as played, unticked songs not played. Off stage: it'll be back later, in
line with its ticks kept. Not tonight: it isn't happening. Finished and Off stage have Undo, which puts it
back on stage as it was. Below it the running order
without the set on now. Each set still to come has ↑/↓ arrows on its row for the host and admins, so
moving one never means unfolding it (back on the row 2026-12-26; the end that can't move is greyed out).
A move shows at once (`useTonight` `onMutate`, `inNewOrder`) and goes back if the save fails; the
estimated times follow with the server's answer, and changed times and detail lines fade up from
amber (`useFlashOnChange`).
Tapping a set unfolds it in place (⌄, one at a time): its tools as plain words
for the host and admins (Put on now · Not tonight, or Not played / Bring back,
then the Aim at form) and Sheet › for everyone (closes the view and shows the set on the sheet); then
its songs with who's on them in plain words, and what it needs. What a set needs (`needsOf`) is grouped
by person and by song, with parts and songs in bold: "Jane isn't coming: bass on Keelhauled, Hangover
and Drink" (red; definite, shown any time, and those parts count as needed), "Bob hasn't checked in
yet: lead guitar on Keelhauled" (grey; softer, they may have forgotten, only once the jam is on), then
"Needs lead guitar and vocals on War Pigs" (amber). Folded, the host sees one tag each: "Jane not
going", "Bob not in yet", "2 open parts" ("1 open part"), or "All here" once it's on; a set whose owner isn't here says
"Sam not here yet" or "Sam Reid not going" instead, for everyone. Your own parts still show in blue. There's no
Reorder mode and no Mark as played (ticking does it).
Dressed like every other page since 2026-12-26 (option A of https://claude.ai/artifact/E8X4u2BrPiNW3CfxLk2AMV):
the desk, a page title ("Run sheet" or "Running order") over "Friday jam · on now" with the red dot,
"Close" as an underlined word at the top right (as in Search everything), desk headings ("On stage",
"To play" (not "Still to come", agreed 2026-12-28: "come" is only ever about people) with "Times are estimates" on the right, "Played", "Not tonight") and each set as a
paper row. Navy is only the band on top of the set on stage, with its still red dot; the big amber
tick sits inside that card and is the one filled button. The finish line and Finish the jam (an
outlined button, the same as at the bottom of the jam page) close the list.
Layout (agreed 2026-12-27, mock-up https://claude.ai/artifact/2LdmcJMAfc3CB3XAToSw8v): under the
title, "Stage", "Order · 2" and "People · 2 missing" pills jump down the same page (not tabs; nothing
is hidden). Then Stage, Order, People, and finishing last (the finish line, then Finish the jam, once).
On a wide screen the stage and People sit on the left, the order and finishing on the right. In Order,
"Played · 3" and "Not tonight · 1" fold away (⌄), and "+ Start a new set" ends To play, for
whoever can start a set on the sheet (the same dashed button and card as on the jam page). Start set
keeps the view open: the set opens in its own row in the order (Undo), with its songs and the song
search open (`AddSongLine` `startsOpen`); Done folds it back into an ordinary row. People is Who's
here, always open (`WhosHere` `isAlwaysOpen`), with, for the host, an amber list at the top of who's on
a song still to come and not here yet ("Jo · drums on Paranoid"), since that's what they act on. Parts on any set, as on the sheet: for anyone who can change a set (the
host and admins included), each song in it (on stage, in an unfolded row, or just started) has a ⌄
that unfolds the sheet's own song (`RunSheetSong`, `SongOnSheet` `isTitleHidden`): part chips to choose
who plays, Lyrics · Tab · Play, "+ Add a part", "− Remove a part"; others see who's on in words.
An unfolded set in the order (agreed 2026-12-27, mock-up https://claude.ai/artifact/CwC4jyrKT7Z635CfCNhiLN):
its details, then the open parts box in amber in place of the tags, then one row of tools
("Put on now · Not tonight · Aim for ⌄ · Sheet ›"), then its songs. "Aim for ⌄" unfolds the hour,
minutes and Save (no "Aim at" label) and folds away after Save; an aim stays under the time. The set
on stage keeps the box just above ✓ Played. The set's ⌄ is in the top right corner, as on every
drawer, with ↑ ↓ under it (mock-up https://claude.ai/artifact/DLzpjRNnBkX2LgpTP8CihZ).

One Live button, on every page but the back office (agreed 2026-12-24, mock-ups
https://claude.ai/artifact/S1FXotYb9v6G7ce177W96g and https://claude.ai/artifact/Sg2R4yMD45zs15CyjpqH37):
while a jam is on, phones get the Live control at the top right, scrolling with the page, in line with
the page's top row, so the bottom of the screen stays free for Undo. Since 2026-12-26 (mock-up
https://claude.ai/artifact/E8X4u2BrPiNW3CfxLk2AMV) it's the corner control's live kind (`LiveCorner`,
`CornerAction` look): "● Live" in desk amber for everyone, no pill and no shadow, the same on phones and
in the wide top bar. A page's own corner controls (the +, Edit on a set) move left of it:
add `roomForLiveBadge` (or use --live-badge-room) to any new one. A still red on-air dot while
something's on, a hollow ring when nothing is, and a small blue tag when
you're up ("up next", "you're on", "3 songs away"; "next" alone was vague). What's on is in its
name for screen readers. It opens the run sheet for whoever can do something there (`opensRunSheet`: the host, admins, and
whoever is on stage while their set is on, as they tick songs off there); everyone else goes to the
live jam's page, at the top (agreed 2026-12-27, mock-up https://claude.ai/artifact/XNVL9gKpKXubzX99QX6zLy).
The jam page's Now line has "Run sheet ›" for the same people and no link for anyone else, and there's
no members' running order overlay. On the jam page's Who's here, members get "+ Write in a guest" only (agreed
2026-12-27, mock-up https://claude.ai/artifact/A5Dqc3XdBumvL53hK9pYGd); a guest's card shows the host
and admins "Here at {jam} · Since 20:15 · written in by Sam" while the jam is on. It doesn't move the jam on: ticking and Start live
only on the sheet, the strip and the run sheet, so they're pressed on purpose. Both
open the running order (the run sheet) full screen, the one allowed full-screen view: the `live` search parameter,
so Close, Escape and the back gesture all close it and you land where you were. Inside, what's on
and the running order; nothing pops up inside it, and Undo toasts show above it, at the bottom of the screen (it covers the nav; `data-live-view` on the page). The jam page's
line opens the same view with its Run sheet › (or Running order ›). On the jam's own page the badge and
the pill step aside while that line is on screen (it already says what's on). Two jams on at once: the button goes to the Jams list.

Checking in (agreed 2026-12-20, mock-up https://claude.ai/artifact/EEM3KyHfLLKTj5goQNgsKy): there's
no separate door view. While check-in is open (`door` on the sheet is set) "Are you going?" becomes
"Are you here?" with one amber "I'm here" button (Undo), then "✓ You're here · 19:46" with "Not here". Under it, "You and 11 others · Who's here ⌄" ("Just you so far" when you're alone, "12 here" when you're not in) opens chips for who's here and, outlined, who's
"Coming, not here yet". Every chip opens the person's card; tapping a name never checks anyone in or
out (agreed 2026-12-27, mock-up https://claude.ai/artifact/PMuHLtARnsRb2xpC7PmzUV). The host and
admins get "+ Check someone in" (who's going first, then member search), "− Check someone out" (who's
here, not you, with when they arrived; hidden when nobody else is here) and "+ Write in a guest", all
with Undo. Home's next-jam card gets the same "I'm
here" on the day. Once the jam is on, a member's name on a song still to come gets a small amber "Not
here yet" (`Slot` `note`) until they check in, and "Who's playing?" puts people who are here first,
tagged "Here" (`QuickPicks`; checked-in guests are offered as "Here tonight"). Guests (agreed
2026-12-27, mock-up https://claude.ai/artifact/X1JFq9Jcicfq2dA4Tm3vg6): writing a guest in on a part
checks them in once check-in is open (going before that), so they're offered for other parts without
retyping; on the jam's day anyone already on the same part on another song comes first, "Lead guitar
on Paranoid tonight" (members too, worked out from tonight's songs, nothing stored). Guest rows carry
a dashed "guest" tag and offer only "Put Big Steve on" (guests can't be asked). Undo of a write-in
takes the name off the part; the guest stays checked in (the host has "− Check someone out"). Being here counts as
going. Location-based check-in was considered and left for later: a web app can't see location in
the background, so check-out on leaving isn't possible.

The line scrolls away with the sheet. The slim pinned bar and Hide ▴ went on 2026-12-24: the Live
pill keeps what's on in view on every page, with "You: in 2" when you're up.

Every free slot looks the same: a thin dashed amber outline with no fill, labelled "Free". Calm, still
clearly tappable. Highlighting gaps for the person looking (their parts, gaps in their sets) was tried
and dropped as confusing; it may come back later as a separate, agreed design.

Person chip: you are always a person icon and "You", never your initials. Others show initials and
name (emerald); guests have a dashed outline and a "guest" tag; people who left show as "Former
member". Attendance is a word beside the chip ("Going", "Checked in", "Not going").

Status, tags and counts (agreed 2026-12-23, mock-up https://claude.ai/artifact/MGaS3TvvnnMbsFv6NVojnJ),
all in `lib/status.tsx`. Status (`StatusDot`): where a jam or set stands, a dot and words, one per
title, no box, always under the title, never beside or above it (agreed 2026-12-28, mock-up
https://claude.ai/artifact/27d75UusnerEmuzeMrKwnT). On a card it's the first fact (`StatusFact`: the dot
in an icon's 16px space, 10px across, words in body size); under a page title on the desk it's the
small `StatusDot` in `text-detail` semibold; in a set's songs line it follows the count. Green on now, amber open or coming up ("2nd up"), grey settled (closed, planned,
played, skipped, finished); it doesn't pulse. Tag (`Tag`): a fact or number worth noticing in a
filled box, never outlined (an outline is a button): blue about you, amber still to fill ("3 free" at
any count, "Frees bass"), green done or present ("Full", "Here"), red only a problem, purple
Backstage's own. Count (`Count`): the amber circle for what waits on your answer, only on Requests
and the Home tab. A standard is quiet "★ Standard" words everywhere.

Confirmation: only for actions that can't be undone (deleting a jam, deleting an account). It lists
what will be lost and what stays, "Cancel" has focus, and the red button repeats the action. Where a
lot of data could be lost, the person types the name (or "delete") first. Everything else is done
straight away with Undo.

## Paper look
The sheet looks like warm off-white paper with notes stuck on it, lying on a steel blue desk,
without going further than that (no handwriting, no torn edges).
- The desk (`desk`, a slight `desk-deep` gradient at the top; `desk-bar` for the header and tab bar)
  is the page background. Anything written straight on the desk uses `desk-ink` / `desk-muted`, its
  dashed "+ ..." buttons and jump links use `desk-action` (amber), and its focus rings
  `outline-desk-ink`. Never put `text-muted`, `text-ink` or `action-*` colours straight on the desk.
- Everything you read or write on is paper: the jam header (with "Are you going?"), each set, jam
  cards, the finished jams list, the login form. `paper` sets ink as the text
  colour, so paper inside the desk needs nothing else.
- Set cards use the `paper` utility: warm stock, fine grain, faint mottling, a lift off the desk.
- Set header (agreed 2026-12-24, mock-up https://claude.ai/artifact/RFv6Luvqtpj9WWy8VUNAAj): the
  name gets the whole width with only the ⌄ beside it; who runs the set under it, as a sentence;
  the description (two lines at most while folded); then the facts with the list icon, "14 songs ·
  47 open parts" (`FreeParts`), and "✓ You're on 2 songs" in blue on a line of its own. "Manage set ›"
  or "View set ›" sits at the right above the songs once the set is open, never on the name's line.
  "Open parts" is the same words as the filter. Open means nobody's on it and nobody's asked. The count is an amber tag at any
  count (red only means a problem, agreed 2026-12-23); "Full" (green) once nothing is. No count with no parts, on a closed jam, or on a
  finished one. A closed set shows the status "Sign-ups closed" in that place, but only when that differs from the jam
  (the jam header carries the jam's own state). On the day its place tonight ("On now", "2nd up",
  "Played", "Skipped") takes the place instead, as a status.
- On phones a song's slots sit three to a row (a grid); wider screens wrap them at a minimum width.
  Long part names wrap. A gap in a closed set is a plain dash (its header already says closed).
- Finished jams show no blank prompts ("+ Add a venue", "+ Start a new set"); an empty one reads
  "Nothing was written on this sheet."
- Jams list cards: "N parts free" (amber) on upcoming jams taking names, "No sets yet" rather than
  "0 sets"; finished jams say "N songs · you played N" (`free_parts_count`,
  `played_songs_count` from `Jam::withListCounts`; `your_played_song_count` from the Jams index).
- Buttons on paper are outlined (1.5px `border-muted/45`, transparent); inputs are `bg-white/70`.
- The jam page and the Jams list are capped at about 720px wide, centred on the desk.
- Free slots: dashed `action-quiet` (3:1 on paper); "I'm in" is white on `action` (4.5:1). Part
  labels on slots are full strength.
- A firm ink rule under the set name; a faint ruled line (`border-rule`) between songs.
- Taken and asked-you slots are filled notes (`note` shadow) with no outline; their fill carries the
  colour. Free and asked slots are dashed blanks on the paper.
- Your own set is marked by the "You" chip, not an outline.
- Status badges are small outlined labels, not filled pills.
- The stage theme uses the same texture, lightened, on dark card stock.

## Row (agreed 2026-12-23, mock-up https://claude.ai/artifact/R6TosC7rE5TZfxAUi6FUN8)

Every list you tap through uses `components/Row.tsx`: `rowTap` on the row's button or link (at
least 48px, 10px above and below), `RowWords` (bold line, 4px, grey detail; `isCut` keeps a summary
of a long value to one line), and one `RowSign` at the right: ⌄ opens here, › another page, ↗ leaves
the app; or a `Switch`; or nothing when the tap acts at once, with Undo. A list's rows share one card
with `rowList` (a line between rows, none above the first), not a card each. In a tray the same row
is `TrayRow`, with its round mark. Rows pick one; chips pick several ("What you play"). The detail
says how things are, never an action ("unschedule" is inside the row, not under it).

## Arrows (agreed 2026-12-23, as iPhone and Android do)
- `ChevronDownIcon` (⌄): more to show right here. The row unfolds in place and the chevron turns
  up (`rotate-180`) when open. Choosing in place (the songbook's "A–Z ⌄") counts as unfolding.
- `ChevronRightIcon` (›): goes to another page in Backstage. Never rotate it. Links in a sentence
  ("You're on 1 song ›") follow the same rule.
- ↗ (`ArrowUpRightIcon`): leaves Backstage (Lyrics, Tab, Play).
- Design language mock-up: https://claude.ai/artifact/GKcFNFGy2cbaRCNBSFVuPT

## Filled buttons and spacing (agreed 2026-12-23)
- One filled colour: amber (`bg-action`), everywhere, sign-in and join included. No black filled
  buttons.
- The live jam is the desk at night (agreed 2026-12-24, mock-ups https://claude.ai/artifact/RsAVmAykcUQJtTamhnpDZ7
  option B and https://claude.ai/artifact/QiuRjSjJjKmm53WfLk4Tyz option A): the Now strip, the running
  order are navy (`bg-live`) with `data-theme="night"`, which gives paper and
  notes their dark versions (others green, you blue, open amber dashed). ✓ Played and Start are the
  amber filled button; the running order's tools are plain underlined words.
  Live is a red on-air dot (`bg-on-air`, holding still), also for "On now" everywhere; the set on
  now has a red edge on its left. Green means other people only.
- Use `filledButton` and `plainButton` from `components/buttons.ts` for the button pair (plain word
  first, then filled, both at the right); don't restyle a filled button by hand.
- Spacing follows Apple and Google: layout (between rows, cards, sections, card padding) in steps of
  8px, small pieces (slots, chips, icons) in steps of 4px. No 2, 6, 10 or 14px. Tap targets 44px or
  more (Apple's 44pt).
- Gap report against the design language: https://claude.ai/artifact/Xv2VjQQaao1GJc4yL8qHXB

## Choices (agreed 2026-12-23, mock-up https://claude.ai/artifact/1WtJi8Yp9MkTfBsL8CgXet)
- What unfolds when you tap a note must never look like a note. No rows of outlined boxes.
- A decision (one or two ways forward): the button pair, plain word then filled, at the right.
- A list (pick one of several: who plays, who you asked, what to do with a part): rows in a tinted
  tray (`bg-page`, rounder corners) with a point aiming at the tapped note. People get initials.
  Removing is red words at the bottom. Rows 44px or more.
- The tapped note gets a ring; tapping it again closes the choices, so no Close or Cancel button.

- Built as `Tray` (features/sheet/Tray.tsx, mock-up https://claude.ai/artifact/5kEekwFc3BrMBLpZ4R691S):
  a tinted tray with a point aiming at the tapped note (`data-note` with `aria-expanded`), the
  question in bold at the top. Decisions put `TrayPair` in it (plain word, then the filled button).
  Lists put `TrayRows` of `TrayRow` in it: a round mark (initial, + or −), the words with a grey line
  under them, a tag or › at the right; removing is red and last. Tapping a person opens their pair
  under the row (Put Jo on, then Ask Jo). The tray points at the tapped note, or with
  `pointAt="song"` at the song's ⌄. No Cancel or Close: tapping the note again closes it.
  Under notes: Swap to drums, asking for a part, Who's playing, a held part's choices, Remove which
  part, adding a song to a set (`pointAt="opener"`: aims at the button marked `data-tray-opener`), checking
  someone in, writing in a guest, the Run by trays, adding a part (on a set and a song's usual parts).
  A word that opens a tray (`ToolWord isExpanded`) darkens while open and the tray points at it.

The last outlined boxes (agreed 2026-12-23, mock-up https://claude.ai/artifact/AteRC3GuPo9Hnz6EM7nHUu):
an outlined box is never a button; the only outlined boxes left are multi-pick chips, which toggle.
A tool inside an open row or under a song is a small underlined word (`components/ToolWord`).
One action inside an open option row is its sentence, then a bold plain word at the right
(`RowAction`: Unschedule, Not played); it acts at once, with Undo. A decision is the button
pair. A dashed amber box always starts with "+": it adds something. `LineButton` is gone.
Corner controls (agreed 2026-12-26, mock-up https://claude.ai/artifact/E8X4u2BrPiNW3CfxLk2AMV): one
`CornerAction` (`components/CornerAction`) for everything at the top right of a page: desk amber, no
box, no shadow, 44px tall. A sign only (+, with a label for screen readers), a sign and word (Edit),
pressed as a filled "Done" while a mode is on, and the live kind (`LiveCorner`), always last on the right.
The + shortcut (`components/NewSetPlus`, a `CornerAction`): a thin desk-amber plus, no circle or outline, at the top
right of the page (beside "Sets"; on a jam's page on the "‹ Jams" row). It opens "+ Plan a set" or
"+ Start a new set" lower down and brings the card to the middle. Only for people who can start a set;
none on a finished jam.

## Text styles (agreed 2026-12-23)
Six styles, named by job. Each sets size, line spacing and, where it has one, weight and font;
colour stays separate. Defined as `@utility` in `app.css`, registered with tailwind-merge in
`lib/cn.ts` (so `cn('text-detail', 'text-muted')` keeps both).

| Class | Size | For |
| --- | --- | --- |
| `text-title` | 30, Space Grotesk, bold, 1.1 | The page's name on the desk |
| `text-section` | 22, Space Grotesk, bold, 1.2 | A section of a page on the desk, between the title and a card's name, in light ink: every `DeskHeading` straight under a page's title (Home's Next jam and Parts you could play, Jams' months, Parts' jam groups, a card's Coming up), Sets' Scheduled and Planned, Looking for performers (2026-12-26; all desk headings 2026-12-28, mock-up https://claude.ai/artifact/Mez1L5oC45HH93rJcsrdKY). A group inside a section (`DeskHeading level={3}`, Sets' months) stays `text-body` bold in desk-muted. A heading is a name: anything relevant about it (a date, a count, a place) goes on a plain `text-detail` line under it (`detail`), as Parts' jam groups do ("Shred the blues" over "Sun 31 Jan 2027"). Use it sparingly, only when the heading needs the fact; most headings have none. A level-3 heading is its own height with 8px under it, not a 44px row, and each jam group under it has 16px above it, so a jam's line belongs to the cards below it (agreed 2026-12-28) |
| `text-heading` | 18, Space Grotesk, bold, 1.25 | A card's name: set, jam, section; a set's row in the running order too (2026-12-27, mock-up https://claude.ai/artifact/MrcSdXnLpUsN9o3nbQGP9i) |
| `text-body` | 14, 1.6 | Rows, sentences, buttons |
| `text-detail` | 13, 1.6 | The grey line under a bold line |
| `text-tag` | 12, semibold, 1.5 | Badges, part names on slots, the tab bar |
| `text-input` | 16, 1.5 | Any box you type in (under 16px an iPhone zooms in) |

Notes (slots) are the one exception to the line spacing: they keep `leading-tight` after their text
style, so a note stays the same compact shape. They're labels, not reading text.

New code uses these, never `text-[13px]` and the like. Areas move over one at a time; once all
have, Tailwind's own sizes (`text-sm`, `text-xs`…) are switched off so a leftover fails the build.

## Icons: one meaning each (agreed 2026-12-23, mock-up https://claude.ai/artifact/DHrBhdrQWSrx6weYU56nUi)
Jams and sets have free-text names (a set called after a band, a jam called anything), so each fact
under a name carries an icon saying what kind of fact it is. Heroicons outline, 16px, `text-muted`,
`aria-hidden`; the words stay.

| Icon | Means |
| --- | --- |
| `TicketIcon` | A jam (also the Jams tab) |
| `QueueListIcon` | A set, or "4 sets" (also the Sets tab) |
| `MusicalNoteIcon` | A song |
| `UserIcon` / `UserGroupIcon` | One person / several (who runs a set, who's going) |
| `CalendarIcon` | When: a date and time. Never a jam |
| `MapPinIcon` | Where: a venue |
| `ClockIcon` | Waiting on an answer (asks on slots) |
| `ArrowsRightLeftIcon` | Lineup changes: people swapping between a set's songs (running order, host and admins; agreed 2026-12-27, mock-up https://claude.ai/artifact/1qusSWDKiufgzrmvGzJFt6) |

- The name of a card or page has no icon: it's what the screen is about.
- Not inside slots, song rows or sentences, where the context already says what things are.
- The running order's rows too: a person for who runs the set, a note for its songs, ⇄ for lineup changes;
  arrival and aim notes have none. Dots between facts stay for screen readers (`sr-only`).
- An icon never stands in for a word, and never means two things.

## Jam card (agreed 2026-12-23, mock-up https://claude.ai/artifact/6uvdciSdwxvmSQBreMxbVY)
- One `JamCard` for a jam coming up or on now, on Jams and Home. The name (no icon, › beside it),
  then one line each: status (`StatusFact`), calendar = when ("in 3 days" in grey, "Tonight · started
  8pm" on the night), pin = where (left out with no venue), list = sets ("2 parts free" in amber
  while open, "featuring …" for featured sets).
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

## Set card facts (agreed 2026-12-23, mock-up https://claude.ai/artifact/4XYPc9jiUGWBdyZz38ddng)
- Under a set's name, `Fact` lines: ticket = its jam ("Not scheduled yet · 6 songs" while planned),
  calendar = when ("Tonight · 2nd up", "On now" in green, the jam's date), person = who runs it
  (people when there are collaborators; `WhoRuns` carries the icon).
- On Sets and a set's own page all three show; on a jam's sheet only who runs it. Short rows
  (Everyone's, Past) keep plain words with no icons.

## Line spacing (agreed 2026-12-23)
- Small and body text (`text-xs`, `text-sm`, and the in-between sizes inside them) use line
  height 1.6, set once in the theme in `app.css`. Never set `leading-*` on body copy to squeeze a
  row; headings keep their own tighter spacing.
- Why 1.6: WCAG 1.4.8 asks for at least 1.5 within paragraphs. Apple and Material run small text
  near 1.33, tuned for single crisp labels; ours are read at a glance on a phone in a dim room, often
  as a bold line with a grey detail line under it, so it gets more room.
- Still to do with the type scale: one gap (4px) between a bold line and its detail line, and fold
  the one-off sizes (`text-[13px]` and the like) into a few fixed sizes.

## Layout
- Phone first. The sheet is a list of sets with songs and their slots.
- Phones have no header (agreed 2026-12-20, mock-up https://claude.ai/artifact/F4E6F4EaSsYNebKdZQymfB):
  the bottom bar says where you are. The Offline / slow-save note floats as a chip at the top centre
  only while it applies. Wider screens keep the header, which holds the nav.
- New version (agreed 2026-12-21, mock-up https://claude.ai/artifact/NFW5VVJqmBr1hx2z2Nygga): every
  response carries `X-App-Build` and the shell `<meta name="app-build">` (`App\Support\AppBuild`, a
  fingerprint of Vite's manifest). Once they differ, "New version · Reload" floats above the
  connection chip on phones and sits in the header on wider screens (`NewVersionMarker`). Coming
  back to the app (`visibilitychange`) asks `/up` which build is live and reloads by itself unless
  you're typing (`lib/newVersion.ts`), so Home Screen apps don't need closing.
- Each place opens with its title on the desk: `font-display text-3xl font-bold text-desk-ink`
  ("Jams", "Sets", "Songbook", "You"); Home's title is a greeting, "Hey, Sam" (first name, agreed
  2026-12-21).
- Spacing on the desk is 12px (`gap-3`) between a place's title, its search box, its filter pills
  and what follows, and between a desk heading and its card. Desk headings line up with the cards'
  left edge and use `DeskHeading` (Home and Jams; `text-section`, see Text styles): a 44px row whether or not it has a link on the
  right, 8px more above it than the gap between cards, so the first heading on Home and on Jams is
  in exactly the same place.
- On tablets and laptops the sheet becomes a grid: songs down the side, parts across the top.
- The live view (and checking in, which lives on the sheet) keep the same colour meanings and slot shapes.

## Icons
Heroicons only (`@heroicons/react`). The same icon for the same thing everywhere. An icon that
carries meaning has an accessible label.

## Accessibility
- Touch targets at least 44px. Nothing relies on hover.
- Visible focus on everything interactive; full keyboard use on laptops.
- Colour is never the only signal: slots also carry a word or icon.
- Text contrast meets WCAG AA in both themes.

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
dot under it, then a paper box with where it sits ("Friday jam · Wed 30 Dec · 2nd up", the jam's name
linking to it; or "Planned · not on a jam yet"), the cog, what it's about and who runs it. Under
that a "Songs" desk heading ("3 songs · 2 free") over a card of its songs. A set on a jam is read
from that jam's sheet (`jamQueryOptions`, inside `LiveSheetProvider`), so changes show on both and
arrive live; a planned set reads its own one-set sheet, with a lock line saying who can see it
("Only you and Jo can see this set until scheduled", counting people asked) and "Schedule for a
jam" (in Options). Scheduling or unscheduling stays on the page, with Undo. On a jam each set has "Manage set ›"
(sets you can change, or the host or an admin can) or "View set ›" (agreed 2026-12-23) at the end
of its name's line, opening its page with "‹ Friday jam" to come back.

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
- "Which jam is this set for? · Friday jam · 2nd up of 6 · unschedule" (or "Which jam is this set for? · Not scheduled yet", opening
  the upcoming jams). Moving straight to another jam isn't offered yet: Unschedule turns the row into
  the jam list.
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

## Home
"Hey, {first name}" as the title. Paper cards on the desk, desk headings above them (`text-desk-muted`, link or button on the right
in `text-desk-action`). Requests (was "Needs you"; a desk heading like the others since 2026-12-21,
mock-up https://claude.ai/artifact/6zixW6YR1LrwWcXj6WYcSy, so Home's first heading lines up with
Jams): "Requests" + amber count badge, then a card with each ask as a sentence with
"set · jam · See the set" (small underlined link) under it, then one filled answer ("I'll play it",
"Let Sam have bass") and the other as a plain word (agreed 2026-12-23, mock-up
https://claude.ai/artifact/CehhCLdfr4hzKLu2YUUbrW, "not an ePOS handheld"). With nothing waiting there's no Requests
section at all (user decision); any empty part of Home isn't shown, and a Home with nothing at all
says "No jams on the sheet yet." Notifications: who and what in bold (`bold` from the API), the
latest three, then "2 more" in place; similar ones aren't grouped yet (left for later). Your next
jam is the jam header in miniature: name, status, when and where ("in 4 days"), › to its sheet,
then the shared `GoingLine` (the same "Are you going?" as the sheet), and "You're on 4 songs ›" to
the sheet on `?show=yours`; your parts aren't listed on Home. On the night the heading is "Tonight",
"I'm here" is the one button, then "Next for you" in the Now strip's words. Parts you could play
(grouped by set since 2026-12-28, mock-up https://claude.ai/artifact/7BnZdKcrWbq5o2QXGaEwJq): your
parts only, the same sets as the page below; up to two sets, the ones at your next jam first with the
most people first, then later jams, then sets looking for performers; up to two songs each with the
sheet's free notes, then "1 more song" (to the set). Each set's top (name ›, the jam only when it
isn't your next one, a face stack with "Priya, Sam and 2 others") and "1 more song" open that set
on Parts you could play (`/parts#set-{id}`, agreed 2026-12-28, mock-up
https://claude.ai/artifact/12b5LQbzNKxQsdFqrUCmPo), a step further into the same list rather than
the set's own page, so names there aren't links. The card keeps what it first showed: a note you take turns to "✓ You" in place
until Home is opened again. "All 9 ›" (counting parts) opens the page. The Home tab shows the count as an amber dot-badge on its icon (`data-needs-you`).

## Parts you could play (agreed 2026-12-28, mock-up https://claude.ai/artifact/BjtoEmaR47L5eE58McgwNF)
`/parts`, a subpage of Home ("‹ Home"). Every open part you could sign up for, the same rules as Home's
gaps plus sets looking for performers, leaving out songs you're already on; anyone can take any part. Grouped **by set**, not by part, so
nobody shows twice: one paper card per set with its name and › to the set, who runs it, everyone on
it once (faces and name links) or "Nobody playing yet", then only the songs with a matching open part,
each with the sheet's free `Slot` notes. Part pills in one sideways row: "Your parts" first and the
default, then your parts, a thin rule, then the rest, each group most open first; one at a time, in
the address (`?part=`). Count on the left ("3 sets · 5 parts"), order on the right: **By jam**
(default; a desk heading per jam, then a "Looking for performers" section), **Most people** (to fill
sets), **Fewest people**; the last two are one list and each card names its jam. No filled buttons.
Tapping a free note signs you up with Undo; it turns into your "✓ You" note **in place**, and nothing
moves or goes until the page is opened again (the list is fetched on opening only, never refetched
while you're on it, even with live updates). Undo makes it Free again in place. Opened at a set (`#set-{id}`, from Home), it scrolls to
that set and rings it (`.set-arrived`): a 2px desk-ink outline 4px off the paper, fading over two
seconds (it stays under Reduce Motion). Not blue (lost on the desk) and not amber (an amber ring
means you're editing a set); use it for any "you came here for this one" on the desk. A set that's
gone leaves the page at the top.

## Motion

Agreed 2026-12-21 (mock-up https://claude.ai/artifact/DD9timdaWgLeeHRMX7M5RQ). Short (150–250ms) and
small; nothing bounces or loops. All of it lives in `app.css` and `lib/motion.tsx`, with no motion
library.
- Changing place uses the router's view transitions (`pageTransitionTypes`): going deeper slides in
  from the right, back slides the other way, a tab change rises 8px as it fades, and search or filter
  changes don't move. The whole screen (`root`) moves, never a page element, so a page left scrolled
  can't glide diagonally (fixed 2026-12-23). Anything fixed that should hold still (the top bar, the
  phone tab bar, the toast, the markers) carries a `.stays-put-*` class: only its new picture shows.
  Mark any new fixed bar the same way. Pages whose data loads after the change wait for it up to
  300ms on the way in (`waitBriefly` in the route's loader), so a quick load changes once with
  content; a slow one changes straight away to its placeholders. `PageMotionTest` checks the motion.
- A `Line` grows open (`.line-open`); closing is immediate.
- A note's colour eases when it changes, and the tick pops in when it becomes yours (not on load).
- The toast slides up and fades as its time runs out (`.toast-life`, length from `UNDO_TIMEOUT_MS`).
- Notes, songs and sets that appear after the sheet has shown ease in (`useArrive`/`Arrives` under
  `SettledAfterFirstShow`); what's there when the page opens just shows. Folding and unfolding a
  played set eases the same way.
- A song opens from its title row (with its ›), never from the space around its notes, and several can
  be open at once. Open, it shows `SongLinks` (Lyrics · Tab · Play, plain links) with a quiet ✕ icon, then the tools
  for the people running the set as small underlined words (https://claude.ai/artifact/C51aFDj9dk4sJXhM6GyWnV), then the parts. `SongLinks` is the one row of song links everywhere: sheet,
  Sets cards, planned sets, the song page and the Now strip.
- Loading (agreed 2026-12-22, mock-up https://claude.ai/artifact/Cf7ujVFACQtB9pcWVjqPVs): where data
  loads after a tap, show `Placeholder` (shape `person`, `line` or `card`) instead of words like
  "Opening…". It takes about the final size at once, only shows after 150ms so fast loads don't
  flicker, and pulses gently. The content then fades in (`useFadeInAfterLoading`, opacity only).
  Start the fetch as the press starts (`Slot`'s `onPressStart`), as the set runner's picks do.
- Under reduced motion: no slides, growth, pops or arrivals; pages and the toast only fade, and
  the changed-note tint is static.

## Sets page sections (agreed 2026-12-26, mock-up https://claude.ai/artifact/MUGQ9EnEvukSdDjqkqhrky)

- Yours and Everyone's: **Scheduled** (Tonight, then by month and jam, as before), **Looking for
  performers** (anyone's on Everyone's; your own looking sets go here too, not under Planned), then
  **Planned**. Planned shows the last two. Past and search stay one list.
- Section headings use `text-section` in desk ink with a faint rule between sections, a count
  ("2 sets") and ⌃/⌄. Tapping folds the section in place; folded, it keeps the count and one muted
  line naming what's in it ("Tonight: Funk hour · Fri 15 Jan: Soul corner"). Planned and Looking
  have a one-line note under the heading; planned cards drop their "Not scheduled yet" line and
  looking cards their status, since the heading says it.
- Folds are remembered on the device (`localStorage` `backstage.sets.folded`, section → day folded).
  On a jam night Scheduled opens again unless it was folded that day. A filter with one section
  has no ⌄. Every section starts open.
- Looking for performers also opens the set's own sign-ups, so it lands on a jam open; Undo puts
  both back (`UpdateSet`).

## Sorting sets, and "see all" under a filter (agreed 2026-12-26, mock-up https://claude.ai/artifact/PtmjXikBJEqD2uoKVj83ci)

- Sets (Yours, Planned, Everyone's) has the songbook's order control: the count left, the order
  right ("By jam ⌄"), opening a strip of By jam (default, the page as before), Newest
  (`created_at`), A–Z and Open parts (most first). It sorts inside each section; off By jam,
  Scheduled is one list and each card says its jam and date ("Tonight" for tonight). The order is
  in the address (`?order=`). Not on Past or search.
- `FilteredNote` goes under a filtered list: Sets Yours "Showing your sets. 3 more by others. See
  everyone's" (`meta.others_count`, only when above 0), Planned "Showing your planned sets. See all
  your sets", a jam's page "Showing sets you're on: 2 of 7. See all sets" (also open parts, parts
  you play). Nothing under Everyone's, Past or All sets.

## Search everything (agreed 2026-12-26, mock-up https://claude.ai/artifact/B7v99jeczkwrtcT3T7dKTH)

- A paper field reading "Search everything" under Home's greeting. It's a button: tapping it opens a full-screen layer (`?find=1`, so back closes it). With the Run sheet, it's one of the two allowed exceptions to "no modals": it covers the whole screen, has one way out (Close, Escape, back) and asks nothing.
- `GET /api/v1/search` (`SearchEverything`) finds songs, people, sets and jams, past and future, but only what you can see already: no one else's private planned sets, no former or unconfirmed members. Each kind is best first (starts-with, then coming up before past); `order` puts the kind with the best match first.
- Under All, three of each kind with "All N ›"; pills with counts narrow to one kind. Each row's detail line is the one that thing shows elsewhere. Songs, sets and jams open their page in the layer's place (`replace`), so back from that page returns to Home.
- People open their person card (›). Only people listed in People are found.
- Recent searches (5, on this phone only, `backstage.search.recent`) show before you type; a search is kept when you open a result or press Enter. Nothing found offers "Find it online and add it to the songbook ›" (the songbook with the words filled in).

## About you and faces (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHCwie6bJ2bzaBzBHnXFWX)

- You › About you (`/you/about`; `/you/plays` redirects) has your photo, "A few words about you"
  (300 characters, saved when you leave the box, "✓ Saved"), "Show me in People" (a switch; your
  name still shows on sheets and sets) and What you play. No Save buttons. The You page shows your
  face and name at the top.
- Photos: "Add a photo" opens the phone's photos or camera. It shows at once while it saves. The phone
  shrinks it first (`shrinkPhoto`: about 1024px JPEG, a few hundred KB; sent as it is if it can't). The
  server cuts a 512px WebP square from the middle (`PeoplePhotos`, GD, upright from EXIF, which
  it then drops). No crop screen. Remove photo goes back to initials with Undo (`me/photo/back`
  restores the file kept in the person's folder until their next upload). No photo yet: a dashed
  amber circle with +.
- Photos live on the photos disk (`filesystems.photos_disk`: `PHOTOS_DISK`, else the default
  disk; on Laravel Cloud, the attached bucket) under `photos/{person id}/`, and are only served
  through `GET /api/v1/people/{person}/photo?v=…` to signed-in members (long cache: the address
  changes with each photo). Leaving Backstage (`RemoveMember`) deletes the photo and bio.
- `PersonFace` shows a photo or initials (green; yours blue) at any size. v1's bio and "Hide me
  from the directory" carry over in the import.
- Person card (`/people/:id`, a page; back goes where you came from, else People): face, name,
  "Plays vocals, keys" (left out when they haven't said), their few words on page colour,
  Coming up (their sets on jams still to come: "Friday jam, Fri 9 Jan · runs the set · vocals on 4
  songs"; planned sets stay private) and "On N sets since joining" (sets at jams that have
  happened; left out at 0). On your own card, what's missing is an amber "+" prompt to About you;
  About you ends with "See your card as others do ›". Guests' cards open; former members' don't.
- People (You › People): "Find someone" (names and bios, on the phone), pills Everyone then each
  part by most players, A–Z rows with face, name, parts (blank when not said), and "(you)" with a blue
  ring. Lists `Person::listed()`: members with a confirmed account who haven't turned off "Show me
  in People"; Search everything uses the same list.
- Faces everywhere: `PersonResource` and search people carry `photo_url` (never for former members).
  `PersonChip` shows the photo in place of initials; yours keeps "You" with your photo in a blue
  ring (the person icon when you have none). Guests and former members never show a photo. The
  Going line's faces and Search everything's people rows use `PersonFace`.
- Names that open a card (agreed 2026-12-26, mock-up https://claude.ai/artifact/VZ6a1YxJEyQiruGVLYntVA):
  ink words with a 2px dotted underline in link blue (`--color-link`, `PersonLink`). Not green
  (green on notes means "fine"), not blue text ("you" is the only blue word). In set headers
  ("Priya Shah's set, with Jo") only on the set page and an open card: a folded card unfolds
  wherever it's tapped, so its names stay plain. "you" and former members never link. In a
  note's tray the name in its heading is the link ("**Priya Shah**'s on drums", `PersonName` via
  `Tray`'s `heading`), for runners and members alike; no separate "card ›" line.
- Admins: back office › Members › "Remove their photo" deletes it for good (no Undo); initials show.

## Going and coming (agreed 2026-12-28)

Other people who aren't there are "not going" before the jam and "not coming" from when check-in
opens (an hour before) until it finishes, the moment "Are you going?" becomes "Are you here?";
everyone sees the same word at the same moment (`goingWord(sheet)` in `features/sheet/tonight.ts`,
mock-up https://claude.ai/artifact/FyPpFnj3j6HqF1TA3TA87j). It covers the running order heading, a
set's tags, the owner tag, the box of what a set needs, a song's line, a slot's "Not going" and Who's
here ("Coming, not here yet", and "Coming" / "Not coming" in Check someone in). Your own answer is
always "Going" / "Not going". Sets are "To play", never "still to come": "come" is only about people.

## Tonight and today (agreed 2026-12-28)

A jam starting before 17:00 says "today" wherever an evening jam says "tonight": "Not today", "Skipped
today", "Here today", "Played today in …", "Bass on Paranoid today", the jam header and cards. The
server picks the word (`Jam::dayWord()`, sent as `day_word` on jams, sets' jams, the display, the
songbook and song pages); the front end only capitalises it (`dayWordTitle` in `lib/dates.ts`). A jam
with no start time is an evening jam. Mock-up https://claude.ai/artifact/FyPpFnj3j6HqF1TA3TA87j.

## Intro tips (agreed 2026-12-29)
- Mock-up https://claude.ai/artifact/D8EP6yKQvtgkDhha6fMUha; wording doc https://claude.ai/artifact/MUGA369GERkdDhKQzNYuwe.
- Only the pages people land on most have tips: Home, a jam, a set, the songbook. Wording lives in
  `resources/js/features/tips/tips.ts`; a new page also needs a case in `App\Enums\TipPage`.
- Tips are plain words about what someone can do, never the names of buttons or parts of the screen.
- `usePageTips(page)` gives the page a `note` (under the title, the purple hint note, one at a time,
  Next amber, Got it plain) and a `button` (the ? beside the title, shown whenever the note isn't).
- Home asks once (`tips` null); No thanks says where tips live, once. With tips on, a page shows its
  tips the first time; Got it or the last tip marks the page seen on the account. The ? never marks.
- No tips by themselves on a jam or set while the jam is on. You › Preferences: Tips switch and
  "Show all tips again".

## Jam card facts (agreed 2026-12-29)
- One fact per line, each with its icon: status, date and time, venue, "4 sets", then the featured
  sets' names after a gold star (left out when none). No count of free parts: Sign-ups open already
  says the jam wants names, and Parts you could play lists the gaps that fit you.
