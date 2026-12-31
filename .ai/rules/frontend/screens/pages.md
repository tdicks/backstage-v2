# Screens: the main pages

Home, Parts you could play, the Sets page, the songbook list, Search everything, About you and the intro tips. A jam's sheet and sets are in `sheet.md`; the look is in `../design-system.md`.

Contents: Home · Parts you could play · Sets page sections · Sorting sets, and "see all" under a filter · Songbook list · Song page · Search everything · About you and faces · Intro tips.

## Home
"Hey, {first name}" as the title. Paper cards on the desk, desk headings above them (`text-desk-muted`, link or button on the right
in `text-desk-action`). Requests (was "Needs you"; a desk heading like the others since 2026-12-21,
mock-up https://claude.ai/artifact/6zixW6YR1LrwWcXj6WYcSy, so Home's first heading lines up with
Jams): "Requests" + amber count badge, then a card with each ask as a sentence with
"set · jam · See the set" (small underlined link) under it, then one filled answer ("I'll play it",
"Let Sam have bass") and the other as a plain word (agreed 2026-12-23, mock-up
https://claude.ai/artifact/CehhCLdfr4hzKLu2YUUbrW, "not an ePOS handheld"). With nothing waiting there's no Requests
section at all (user decision); any empty part of Home isn't shown, and a Home with nothing at all
says "No jams on the sheet yet." "What’s happening" (renamed from Notifications 2026-12-29; on laptops down the right of Home) is a timeline (agreed 2026-12-29, board D of
https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu): "Since your last visit · Mon 21:40" over the new
ones (up to five, then "2 more" in place), then "Earlier" over the latest two already seen, faded.
Each has the face of who did it on the line (`who`; a calendar for jam news), the notice with who
and what in bold (`bold`), and under it what it's about ("Your set · Heavy hour" in blue, or
"Heavy hour · Friday jam") and when. No colour dots, no Clear: leaving Home, or putting the app
away, marks what it showed as seen (`useSeenOnLeavingHome`, `up_to` the newest shown). Your next
jam is the jam header in miniature: name, status, when and where ("in 4 days"), › to its sheet,
then the shared `GoingLine` (the same "Are you going?" as the sheet), and "You're on 4 songs ›" to
the sheet on `?show=yours`; your parts aren't listed on Home. On the night the heading is "Tonight",
"I'm here" is the one button, then "Next for you" in the Now strip's words. Parts you could play
(grouped by set since 2026-12-28, mock-up https://claude.ai/artifact/7BnZdKcrWbq5o2QXGaEwJq): your
parts only, the same sets as the page below; up to five sets (two until 2026-12-30), the ones at your next jam first with the
most people first, then later jams, then sets looking for performers; up to three songs each (user decision 2026-12-30) with the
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

### Best for you (agreed 2026-12-30)
`App\Support\Suggestions\PartSuggestions` scores open parts from someone's own history
(`PlayerProfile`, four grouped queries per request, nothing stored): knows the song on this part 5,
played it on this part 4 or another part 2, played the artist 2, a genre or decade they play a lot
of 1 each (3+ songs and 30% of what they've played), a standard 1, people on the set they've played
with 0.5 each up to 1 a set, leaving out regulars (in 60% of their last 10 sets). Home's card puts
sets by their best song first (ties keep the usual order: next jam, most people) and songs by their
best part. A song with a reason has a purple ? by its title (`WhatsThis`, user decision 2026-12-31;
the reason sat under the artist before) whose bubble says the heaviest reason: "You know this song", "You
played this song in November", "You played this song on keys", "You’ve played Stevie Wonder
before", "You play a lot of Soul & Funk", "You play a lot of 70s songs", "A standard". Who you've
played with is never the reason (nearly everyone has), only a lift. You › Preferences has
"Suggestions from what you’ve played" (`users.suggestions`, on by default, `PUT me/suggestions`):
off, Home lists the parts you play, soonest jam first, with no reasons, using nothing else about
you. Next: "Show me something different" and a "Best for you" order on this page.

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

## Songbook list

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

## Song page (agreed 2026-12-29, mock-up https://claude.ai/artifact/7KkwJd1ypK51739nALnt8J)
- Laid out like a set's page: the title (h1) and artist on the desk, then a paper box of facts, one a
  line with its icon (★ Standard, length, Added by with the name opening their card), the Lyrics ·
  Tab · Play words, and "+ Add to one of your sets" full width.
- Then desk headings (h2), each over its own card: What you play (multi-pick chips, blue with a tick
  when yours, and "Tap each part you can play on this song."), Who knows this song (a row per part:
  faces, then names that open cards, a filled "Here" or "Going" tag on a jam day), and Sets with
  "Played 7 times since Mar 2025" on its right, grouped (h3) Coming up and Played. Each set is a
  `Row` with › to its page. Played shows five; "See all N" with ⌄ unfolds the rest in place.
- No title, artist, usual parts or Mark as a standard controls: the back office does those.

## Search everything (agreed 2026-12-26, mock-up https://claude.ai/artifact/B7v99jeczkwrtcT3T7dKTH)

- On every page since 2026-12-29 (boards E and G of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu; Home's box is gone): on a laptop "Search" with the magnifying glass at the right of the header, made like the place links beside it; on a phone the glass at the page's top right, a `CornerAction` left of nothing but the Live badge; "/" opens it on a laptop. It opens a full-screen layer over the page you're on (`?find=1` on any page, `SearchLayer` in the app shell, so back closes it and you stay where you were). A page's own search box (Sets, a jam, the songbook, People) only searches that page. With the Run sheet, it's one of the two allowed exceptions to "no modals": it covers the whole screen, has one way out (Close, Escape, back) and asks nothing.
- `GET /api/v1/search` (`SearchEverything`) finds songs, people, sets and jams, past and future, but only what you can see already: no one else's private planned sets, no former or unconfirmed members. Each kind is best first (starts-with, then coming up before past); `order` puts the kind with the best match first.
- Headed like a page (since 2026-12-30, board H of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu): the h1 "Search" with "✕ Close" at the top right, where the phone's magnifying glass was; the field under the title, then the filters. On a laptop the layer starts under the header, which stays in view with Search as the current place (`data-finding` on the header).
- Filters, always there, always in this order: All · Jams · Sets · Songs · People. Counts show once you've typed; a kind with nothing found is dimmed but can still be chosen. A chosen filter stays chosen while you type and changes the field's hint ("Find a song or artist"); each time Search opens it starts on All, as we can't guess what you're after. Recent searches show under All only.
- Under All, the kinds come best match first (`order`), three of each with "All N ›". Each row's detail line is the one that thing shows elsewhere. Songs, sets and jams open their page in the layer's place (`replace`), so back from that page returns to Home.
- People open their person card (›). Only people listed in People are found.
- Recent searches (5, on this phone only, `backstage.search.recent`) show before you type; a search is kept when you open a result or press Enter. Nothing found offers "Find it online and add it to the songbook ›" (the songbook with the words filled in), under All or Songs.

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

## Song rows with free-part notes (user decision 2026-12-31)
- `OpenSongs` (Home's card and Parts you could play): at most three notes to a row, the rest on the
  next row, in equal columns (`5.25rem`, `6rem` from `sm`). The song's words keep at least `7rem`; when
  the notes don't fit beside them they go under them, right-aligned, never squeezing the title to a
  word a line or running off the card.

## Intro tips (agreed 2026-12-29)
- Mock-up https://claude.ai/artifact/D8EP6yKQvtgkDhha6fMUha; wording doc https://claude.ai/artifact/MUGA369GERkdDhKQzNYuwe.
- Only the pages people land on most have tips: Home, a jam, a set, the songbook. Wording lives in
  `resources/js/features/tips/tips.ts`; a new page also needs a case in `App\Enums\TipPage`.
- Tips are plain words about what someone can do, never the names of buttons or parts of the screen.
- `usePageTips(page)` gives the page a `note` (under the title, the purple hint note, one at a time,
  Next amber, Got it plain) and a `button` (the ? beside the title, shown whenever the note isn't,
  and never with tips off: turning tips back on in Preferences brings it back; user decision 2026-12-31).
- Home asks once (`tips` null); No thanks says Preferences turns them on, once. With tips on, a page shows its
  tips the first time; Got it or the last tip marks the page seen on the account. The ? never marks.
- No tips by themselves on a jam or set while the jam is on. You › Preferences: Tips switch and
  "Show all tips again".
