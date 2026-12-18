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

Slot states: free (amber), you (sky), someone else (emerald), not taking names (muted, lock,
labelled), can't work (red, with the reason).

Free slots come at two volumes, both amber and both labelled "Free":
- **Normal** (the default): thin dashed amber outline, no fill. Calm, still clearly tappable.
- **Highlighted** (the exception): solid amber border, amber tint, bold. Only when the gap is for
  the person looking: one of their parts, or a gap in a set they run. The server decides this and
  sends it with the slot; the accessible name says why ("one of your parts", "a gap in your set").
- Nothing is highlighted when the person hasn't said what they play (except their own sets), or in
  host and door views. If everything stands out, nothing does.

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
