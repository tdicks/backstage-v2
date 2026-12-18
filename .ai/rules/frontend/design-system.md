# Design System

## Colours mean things
Use the tokens, never raw colours, so meaning stays consistent.

| Token | Means | Example |
| --- | --- | --- |
| amber | Something you can or should act on | A free slot, sign-ups closed warning |
| sky | Specific to you | Your name on the sheet |
| emerald | Someone else's, or done | Another person's name; saved |
| dark emerald | Live jam | Live view header, "now playing" |
| purple | Worth knowing; a gap you could fill | A free slot matching your parts |
| red | Error or a problem to resolve | A slot that can't work (person not coming) |

New since you last looked: a small sky dot on the item.

## Shared building blocks
One component per concept, used everywhere the concept appears: **Slot**, **Set card**, **Set
song row**, **Person chip**, **Status badge**, **Undo toast**, **Connection marker**,
**Confirmation** (irreversible actions only). A feed item, a sheet row and the live view all use
the same Slot. Extend a building block with a variant before creating a lookalike.

Slot states: free (amber, dashed), a gap for you (purple, dashed), you (sky), someone else
(emerald), not taking names (muted, labelled), can't work (red).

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
