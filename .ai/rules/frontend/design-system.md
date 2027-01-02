# Design System

The look and the shared building blocks, for every screen. Read the Design check first. What particular screens do lives in `screens/` (see the index): `screens/sheet.md` (a jam's sheet, sets, parts), `screens/live.md` (the night itself: live view, run sheet, Live button, checking in) and `screens/pages.md` (Home, Parts you could play, Sets page, songbook list, Search everything, About you, intro tips).

Contents: Design check · Colours mean things · Shared building blocks (Slot states, one person on several parts, free slots, Person chip, status, tags and counts, What's this?, Confirmation) · Paper look · Row · Arrows · Filled buttons and spacing · Choices · Text styles · Icons: one meaning each · Line spacing · Layout · Icons · Accessibility · Motion.

## Design check (agreed 2026-12-27)
These are the rules most often missed. Go through every item, naming each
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
| lilac (`free-jam`) | A free jam, not a set of songs | Its row in the running order, its card and "Free jam" tag |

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

### Slot states

Slot states: free (amber), you (sky), someone else (emerald), asked (dashed emerald, clock,
"Asked Jo": held while they decide), asked you (amber, "Priya asked you" with "I'm in" / "Not this
time"), sign-ups closed (dotted outline, lock, "Closed"), can't work (red, with the reason). Only people with
an account are asked; a guest's name is written straight in.

### One person, several parts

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

### Free slots

Every free slot looks the same: a thin dashed amber outline with no fill, labelled "Free". Calm, still
clearly tappable. Highlighting gaps for the person looking (their parts, gaps in their sets) was tried
and dropped as confusing; it may come back later as a separate, agreed design.

### Person chip

Person chip: you are always a person icon and "You", never your initials. Others show initials and
name (emerald); guests have a dashed outline and a "guest" tag; people who left show as "Former
member". Attendance is a word beside the chip ("Going", "Checked in", "Not going").

### Status, tags and counts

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

### What's this? (agreed 2026-12-31)

`WhatsThis` (`components/WhatsThis.tsx`): a small outlined purple ? (filled while open) that opens a
solid purple bubble, white words, pointing at the ?: above it, or below when there's no room. It
floats over the page so nothing moves; a tap anywhere, scrolling or Esc closes it, so one is open at
a time. For a short worth-knowing sentence about one thing (first: why a song is suggested), never
for something needed to act. Use it for any later "what's this?" rather than a new pattern.

### Confirmation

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
  47 open parts" (`FreeParts`), and "✓ You're on 2 songs" in blue on a line of its own. Once the set
  is open, "Manage set" or "View set" is the last row, after the songs: a full-width `Row` with › at
  the right edge, as at the foot of a Material card (changed 2026-12-29, mock-up
  https://claude.ai/artifact/RCPDppAHo2x2cvqfAvYArh). Never on the name's line, and not above the
  songs, where it read as one more song.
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
- Laptops (agreed 2026-12-29, board F of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu): phones
  stay exactly as they are; wide layouts only start at `lg` (1024px), and the page is up to 1152px
  (`max-w-6xl`). A page about one thing (a jam, a set, a song, a person) uses two columns: a narrow
  one on the left for the thing itself (title, its details, its controls, search and filters, its
  main button), and a wide one for what belongs to it (a jam's sets and songs). Home is the
  exception: its cards on the left, What's happening down the right. On phones the columns stack
  in the same order as before (`contents` wrappers and `order`, never a second copy).
  You (agreed 2026-12-30, board I): You's column (title, face, the list of your pages, Log out) takes
  a third on the left of each of your pages (`YouPage`, `YouLinks`), with the open page's row
  darker, an ink bar on its left and no ›; the page takes two thirds, its title still the page's h1
  at section size. You itself shows Your details on the right. Phones: You is the list, each page has
  "‹ You". A set (agreed 2026-12-30, board J): "‹ Sets", its name, status and box (jam, who runs it,
  description, ⚙ options unfolding in the box) on the left, 21rem; Songs on the right. A song (board K): "‹ Songbook", title, artist and its box (facts, links, "+ Add to one of
  your sets") on the left; What you play, Who knows this song and Sets on the right. Admin on You is a
  box of its own between your pages and Log out (agreed 2026-12-30). A person (board L): "‹ People" and their card on the left; Coming up and how many sets
  they've been on to the right. Lists (agreed 2026-12-30, boards M–R): title, finding, filters (a list under "Show", via
  FilterPills isListOnWide) and order on the left, 21rem; results on the right, cards two across. Sets (one column; each set shows its first three songs with your parts and the free ones, board S2; the notes work as on the set page: free signs you up, yours takes your name off, with Undo, and the list holds still until you leave), Songbook, Parts you could play (one column, like Sets), Jams (a third and two thirds: a month calendar on the left that stays in view, ← → for other months, jam days ringed with their status dot, yours filled blue, picking a day goes to its jam, board T1; the jams one column on the right; Find a jam, set or song above the calendar on every width, finding by name, venue, set or song, finished jams too, each saying why, the calendar marking only what's found, board T3), Who's going (parts on the left, people in two columns) and People on You (two across) are done (the Songbook's A–Z moves under the
  order, via useIsLaptop; a letter or artist with one song keeps its card's width). Planned next, in order: a song (done) (title, links and "+ Add to one of your
  sets" on the left; What you play, Who knows this song and its sets on the right), a person, then
  Sets, Songbook, Parts you could play, Jams (cards in a grid) and the people lists.
- Free slots: dashed `action-quiet` (3:1 on paper); "I'm in" is white on `action` (4.5:1). Part
  labels on slots are full strength.
- One faint ruled line (`border-rule`) inside a set: under its facts once open, between songs and
  above its last row. No firm ink rule: it looked out of place (changed 2026-12-29).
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
- When a line offers another way forward (agreed 2026-12-21, "I'm interested"), it goes before the
  filled one as `outlinedButton`: I'm interested · Take it. Still one filled button per line.
- Cancel (user decision 2027-01-01): a tray that confirms taking you off something keeps Cancel
  (Cancel · Take my name off), the safe way out of a mistaken tap. A tray that only offers ways in
  (Take it, I'm interested: each with Undo) has no Cancel; tapping the note again closes it.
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
pressed as a filled "Done" while a mode is on, and the live kind (`LiveCorner`). On phones the app shell owns the far right: Live on the night, then Search everything's magnifying glass last of all (agreed 2026-12-29); a page's own corner controls sit left of them (`--live-badge-room`, `roomForLiveBadge`).
The + shortcut (`components/NewSetPlus`, a `CornerAction`): a thin desk-amber plus, no circle or outline, at the top
right of the page (beside "Sets"; on a jam's page on the "‹ Jams" row). It opens "+ Plan a set" or
"+ Start a new set" lower down and brings the card to the middle. Only for people who can start a set;
none on a finished jam.

## Text styles (agreed 2026-12-23)
Heading levels step down one at a time, largest first: the page title is h1, a section on the desk h2,
cards under it h3, their songs h4. Never skip a level (agreed 2026-12-29). `SetCard`, `SetOnSheet`,
`SetSongRow` and `SongOnSheet` take a `level` for this; a test checks the order on the jam page.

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
- With a mouse, everything clickable shows the pointing hand (`cursor: pointer`, agreed 2026-12-29): set once in
  `resources/css/app.css` for buttons, `summary`, `select`, choice labels and button-like roles; disabled keeps the
  arrow. Make clickable things buttons or links (never a `div` with `onClick`) and they get it for free.
- Colour is never the only signal: slots also carry a word or icon.
- Text contrast meets WCAG AA in both themes.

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
  content; a slow one changes straight away to its placeholders. A route whose loader waits for
  its data (`ensureQueryData`) shows `PagePending` after the same 300ms (`defaultPendingMs`, agreed
  2026-12-29): a place's heading, or none on a page inside one, over card placeholders. `PageMotionTest` checks the motion.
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
