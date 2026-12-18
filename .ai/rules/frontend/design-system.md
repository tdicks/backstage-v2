# Design System

## Colours mean things
Use the tokens, never raw colours, so meaning stays consistent.

| Token | Means | Example |
| --- | --- | --- |
| amber | Something you can or should act on | A free slot, sign-ups closed warning |
| sky | Specific to you | Your name on the sheet |
| emerald | Someone else's, or done | Another person's name; saved |
| dark emerald | Live jam | Live view header, "now playing" |
| purple | Worth knowing | A hint or tip; the example-sheet note |
| red | Error or a problem to resolve | A slot that can't work (person not coming) |

New since you last looked: a small sky dot on the item.

## Shared building blocks
One component per concept, used everywhere the concept appears: **Slot**, **Set card**, **Set
song row**, **Person chip**, **Status badge**, **Undo toast**, **Connection marker**,
**Confirmation** (irreversible actions only). A feed item, a sheet row and the live view all use
the same Slot. Extend a building block with a variant before creating a lookalike.

Slot states: free (amber), you (sky), someone else (emerald), asked (dashed emerald, clock,
"Asked Jo": held while they decide), asked you (amber, "Priya asked you" with "I'm in" / "Not this
time"), not taking names (muted, lock, labelled), can't work (red, with the reason). Only people with
an account are asked; a guest's name is written straight in.

One person, several parts: when someone holds more than one part on a song, those slots show as
**one note** ("Bass & Backing vocals", name once), where their first part sits. Tapping your own
combined note opens a line under the song ("Take your name off:" then a tick button per part),
never a pop-up. Tick any number of parts, then one button confirms ("Take off bass and backing
vocals"; "Take off all your parts" when all are ticked), with Cancel beside it and Undo after. One part only: tapping takes your name off straight away, with
Undo. Signing up for another part on a song you're on joins your note. On the tablet grid each part
keeps its own cell (columns can't merge); later cells say which other part ("also vocals").

Every free slot looks the same: a thin dashed amber outline with no fill, labelled "Free". Calm, still
clearly tappable. Highlighting gaps for the person looking (their parts, gaps in their sets) was tried
and dropped as confusing; it may come back later as a separate, agreed design.

Person chip: you are always a person icon and "You", never your initials. Others show initials and
name (emerald); guests have a dashed outline and a "guest" tag; people who left show as "Former
member". Attendance is a word beside the chip ("Coming", "Checked in", "Not coming").

Status badge: one per header, plus a second only for a problem. "Needs you" (solid amber, e.g.
"2 gaps for you") belongs on headers and Home, never inside the sheet.

Confirmation: only for actions that can't be undone (deleting a jam, deleting an account). It lists
what will be lost and what stays, "Keep it" has focus, and the red button repeats the action. Where a
lot of data could be lost, the person types the name (or "delete") first. Everything else is done
straight away with Undo.

## Paper look
The sheet looks like white paper with notes stuck on it, without going further than that (no
handwriting, no torn edges).
- Set cards use the `paper` utility: near-white stock, fine grain, faint mottling, a soft lift.
- A firm ink rule under the set name; a faint ruled line (`border-rule`) between songs.
- Taken and asked-you slots are filled notes (`note` shadow) with no outline; their fill carries the
  colour. Free and asked slots are dashed blanks on the paper.
- Your own set is marked by the "You" chip, not an outline.
- Status badges are small outlined labels, not filled pills.
- The stage theme uses the same texture, lightened, on dark card stock.

## Layout
- Phone first. The sheet is a list of sets with songs and their slots.
- On tablets and laptops the sheet becomes a grid: songs down the side, parts across the top.
- Live and door views use the dark theme by default with the same colour meanings and slot shapes.

## Icons
Heroicons only (`@heroicons/react`). The same icon for the same thing everywhere. An icon that
carries meaning has an accessible label.

## Accessibility
- Touch targets at least 44px. Nothing relies on hover.
- Visible focus on everything interactive; full keyboard use on laptops.
- Colour is never the only signal: slots also carry a word or icon.
- Text contrast meets WCAG AA in both themes.
