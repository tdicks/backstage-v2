# SPA Architecture

## Layout of `resources/js/`
| Folder | Holds |
| --- | --- |
| `routes/` | TanStack Router file-based routes, one per screen. Routes load data and compose features; little markup. |
| `features/<area>/` | Everything for one area: `sheet`, `songbook`, `sets`, `home`, `you`, `live`, `door`. Components, hooks and queries for that area. |
| `components/ui/` | shadcn/ui primitives (generated, lightly edited). |
| `components/` | Shared building blocks used by more than one feature (slot, set card, person chip, badges, Undo toast, connection marker). |
| `lib/api/` | The one API client and generated types. |
| `lib/realtime/` | Echo setup and the connection state (`echo.ts`). What an event refetches lives with the feature (`features/sheet/liveSheet.tsx`). |
| `lib/offline/` | The write queue and connection state. |
| `lib/` | Small shared helpers. |

A feature may import from `components/` and `lib/`, never from another feature. Move something
to `components/` when a second feature needs it.

## TypeScript
- `strict` on. No `any`; use `unknown` and narrow.
- API types come only from the generated OpenAPI types. Never hand-write a response type.

## Routing
- TanStack Router with file-based routes and typed search params (filters like "Gaps for me" live
  in the URL so they survive reloads and can be shared).
- Route loaders prefetch with TanStack Query (`ensureQueryData`) so screens open with data.
- The five places are the top-level routes. Live and door views are child routes of a jam.
- Code-split per route.

## State
- Server state: TanStack Query only.
- A planned set's page reuses the sheet's set and song lines, which keep a sheet in the cache by jam
  id, so it lives under a one-set stand-in sheet at `sheetKeys.jam(-setId)` (`features/sets/queries.ts`).
  `peopleSearchOptions` leaves a negative jam id off the request.
- UI state: local component state. Lift it only as far as needed.
- No global store library. Ask before adding one.

## Interaction rules (from the product principles)
- No modal or dialog except the irreversible-action confirmation component.
- No Submit buttons for everyday edits; inputs save on change or blur.
- Removals show the Undo toast instead of asking first.
- Every tap target is at least 44px; nothing depends on hover.
