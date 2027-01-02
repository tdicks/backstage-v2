# Screens: the night itself

A jam on its day and while it's on: ticking songs off, the live view, the run sheet, the Live button, checking in. The sheet before the night is in `sheet.md`; the look is in `../design-system.md`.

Contents: Ticking songs off · The live view · A free jam · The run sheet · The Live button · Checking in · Tonight and today.

## Ticking songs off

Ticking songs off (agreed 2026-12-19, mock-up https://claude.ai/artifact/WQMopV6zEhkorh1ebMQiKJ):
lives in the song's line (tap the title), not on the row, because the live view will do most of the
ticking and the sheet is for corrections. Whoever can tick off (`tick_off`: the set's runners and
admins) gets "✓ Played" after Lyrics and Tab ("Not played" once played); either closes the
line with Undo. Everyone sees "✓ Played 21:40" by the title (wrapping under a long one) and the
slots fade a little. A round button pinned to each row was tried and dropped: it covered long titles.

## Members and the running order (user decision 2027-01-01)

The running order is the host's and admins' alone (`seesRunningOrder`: arrange, plan or aim). The order
on the night can change until the host starts a set, so members aren't told what might not happen.
This overrides anything older below. Members get no places ("2nd up", "2nd up of 6"), no aimed times
(the API leaves `aimed_at` and `place` out for them), no "X next" / "X up first" in the line under the
jam's name, and no "You're up next" / "up next" across sets (`upcomingForYou`: only the set on stage).
Within the set on stage, the line, the Live tag ("up next", "2 songs away", "you're on") and Home's
Next for you still say when you're up. Whoever's on stage still opens the run sheet to tick their set
off, without the Order section or its jump pill. Mock-up https://claude.ai/artifact/VhHqXHhfLoe8m3mDtpr7gZ.

## The live view

The live view is the sheet itself (agreed 2026-12-19, mock-up
https://claude.ai/artifact/Pbw8L2V97nLwB9u63En5FA). On the day, one navy line sits under the jam's name (agreed 2026-12-25, mock-up
https://claude.ai/artifact/UN6eR8PUXTDUfLpAcF71xA, `TonightLine`): the set on now in bold over "2 of 4 ·
Priya's set next" (or "last set"), "You're up next" in blue when you're up, and "Run sheet ›" as amber
words for the host and admins (not a filled button since 2026-12-26, so "I'm here" stays the one), a quieter underlined "Running order ›" for everyone else. Before it goes
live it says "Tonight" over "Starts at 19:00" (started by hand, user decision 2026-12-30: past the time, the host reads "Not started yet · due at 19:00" with the amber Start the jam under it, everyone else "Starting soon"; the run sheet says "Tonight · starts at 19:00" with Start the jam); with nothing on, "Nothing on yet" over "Heavy hour up
first"; a free jam on stage shows its name over "Free jam · Priya's set next". It's the same on every width, with no column beside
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
Members saw places and aimed times only until 2027-01-01 (now neither, see above); in the running order no
time column at all (agreed 2026-12-25, more room for names: the sections already give the order),
with "2 songs · aim 21:00" as the set's detail and the drop-down under the name, no "Times are estimates" or "Finishes about", and "Sam" alone for what's up
first. Nothing on stage (agreed 2026-12-24, mock-up
https://claude.ai/artifact/TaBKTssy8u6qAnz9Qg55Vz): the jam goes live empty, and a set leaving the stage
(Finished, Off stage or Not tonight) clears it. The strip says "Nothing on yet" (or "Nothing on ·
Heavy hour played"), "Up first"/"Up next" and the set; whoever can move the jam on sees its songs,
length and readiness and an amber "Start Heavy hour →" (Undo clears the stage again); everyone else
sees "Sam · about 20:15", and the blue box counts the set's first song as next.

## Planning before the day

The run sheet opens on any upcoming jam for the host and admins (user decision 2027-01-01, mock-up
https://claude.ai/artifact/VhHqXHhfLoe8m3mDtpr7gZ), from the first row under the jam's cog: "Run
sheet" over "Running order and timings · 3 sets" (a host who isn't an admin gets the cog for this row
alone). Members never see a running order before the night. The sheet's `plan` holds the order for
them (`tonight` stays empty, so the jam page is unchanged; `asNight` swaps it in for the view). The
stage box reads "Fri 8 Jan · starts at 20:00" and "Start the jam shows here on the day."; times read
"Times if we start on time". ↑ ↓ and Skip are `plan` (any day until the jam finishes); Put on now,
ticking and Not played stay `arrange` (the day). No notices when sets move or are skipped.
Its People section, until check-in opens, says who said what (`answers`, host and admins only):
"Running a set, hasn't said" in amber (runner · set), "Not going" in red with their parts on sets
still to play, then "Going · N" and "Maybe · N" by name. Who's here takes over once check-in opens.
"Not tonight" is **Skip** everywhere (user decision 2027-01-01): a word that reads the same on any
day, pairing with the "Skipped" mark and Bring back; the heading is "Skipped · 1".

## A free jam

A free jam (user decision 2027-01-02, mock-up https://claude.ai/artifact/FhzqNMG2stYsT1C9d15KyX;
`features/sheet/FreeJam.tsx`) is a set the host and admins (`plan`) add to the running order: a
name ("Free jam" when left empty), a length (15 min to start, 5 to 60 in fives) and no songs, parts or
sign-ups. It's for people who sorted something out between themselves. It replaced the untimed free
jam of 2026-12-24.
- Optional (user decision 2027-01-02, mock-up https://claude.ai/artifact/KgisKFAVkw4MEKBB7EFfd2): a
  description (140 characters; the sheet card, the running order, on stage and the venue screen),
  who's playing (up to 12: people from the app, found by name, or written-in names with a dashed
  outline; app people's names open their card, and they're told "You're on stage: Birthday band"
  when it goes on) and notes (500 characters; the host and admins only, on an amber strip in the
  order and on stage; the server sends them to nobody else). Edit replaces who's playing.
- Adding: "+ Free jam" sits beside "+ Start a new set" at the end of To play, on any day ("Add to the
  order"). The empty stage's "Free jam" opens the same form, and "Start free jam" puts it straight on.
  Both have Undo.
- In the order: a lilac row (`bg-free-jam-soft`, the colour means a free jam) with a "Free jam" tag, its
  time and length. ↑↓, Put on now, Skip, Aim for, Edit (name and length in place) and Remove (Undo
  restores it) work. It can't be removed while on stage.
- On stage: its own card in the run sheet, "Since 21:40 · 4 min left of 15" for the host and admins
  ("3 min over" in amber, with no notice). Off stage and Edit are plain words, and Finished is the big
  button. Finished records how long it ran ("ran 18 min (15 planned)" in Played); the toast says
  "Birthday band finished · 18 min". The timings use its length, or what's left of it once it's on,
  and the set after it sets up from empty.
- On the sheet: a slim lilac card for everyone, with its name, the tag, its description and who's
  playing, and "About 15 min", then "Played · 18 min". It shows under All and when its name is
  searched for. It's not in Sets, search, people's sets or played history.
- The venue screen: "Free jam" as the label, its name large, the description under it, then who's
  playing. In "Sets tonight" it's a row with who's playing, and the room is never told how long is
  left.

## The run sheet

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

## The Live button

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

The line scrolls away with the sheet. The slim pinned bar and Hide ▴ went on 2026-12-24: the Live
pill keeps what's on in view on every page, with "You: in 2" when you're up.

## Checking in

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

## Tonight and today (agreed 2026-12-28)

A jam starting before 17:00 says "today" wherever an evening jam says "tonight": "Not today", "Skipped
today", "Here today", "Played today in …", "Bass on Paranoid today", the jam header and cards. The
server picks the word (`Jam::dayWord()`, sent as `day_word` on jams, sets' jams, the display, the
songbook and song pages); the front end only capitalises it (`dayWordTitle` in `lib/dates.ts`). A jam
with no start time is an evening jam. Mock-up https://claude.ai/artifact/FyPpFnj3j6HqF1TA3TA87j.
