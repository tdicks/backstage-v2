# Rules Index

Read this first, then load every matching rule file before planning or editing. Rule paths below
are relative to `.ai/rules/`.

## Always load
- .ai/rules/core/product-principles.md
- .ai/rules/core/project-baseline.md
- .ai/rules/workflows/testing-and-validation.md
- .ai/rules/workflows/working-agreement.md

## Path-based map
- app/Models/**, database/migrations/**, database/factories/**, database/seeders/**
  - domain/core-model.md
  - domain/permissions-and-abilities.md

- app/Actions/**
  - domain/core-model.md
  - domain/permissions-and-abilities.md
  - api/concurrency-realtime-offline.md

- app/Policies/**
  - domain/permissions-and-abilities.md

- routes/api.php, app/Http/Controllers/Api/**, app/Http/Requests/**, app/Http/Resources/**
  - api/api-conventions.md
  - domain/permissions-and-abilities.md

- routes/channels.php, app/Events/**, app/Broadcasting/**
  - api/concurrency-realtime-offline.md

- app/Http/Middleware/**, config/auth.php, config/sanctum.php
  - api/authentication-and-guests.md

- app/Support/Songbook/**
  - domain/songbook.md

- app/Console/Commands/Import/**, app/Import/**, config/database.php (legacy connection)
  - domain/data-import.md
  - domain/songbook.md
  - domain/core-model.md

- app/Notifications/**, app/Support/NotificationTypeCatalog.php
  - domain/notifications.md

- resources/js/**
  - frontend/spa-architecture.md
  - frontend/data-fetching.md
  - frontend/design-system.md (the look and shared building blocks; every screen)
  - frontend/copy-and-language.md
  - plus the `frontend/screens/` file for the screen in hand (below). Each starts with a Contents line.

- resources/js/features/sheet/**, resources/js/features/sets/** (not SetsView, SearchResults),
  resources/js/components/{JamCard,SetCard,SetSongRow,Slot,WhoRuns,FreeParts,NewSetPlus}*
  - frontend/screens/sheet.md

- resources/js/features/sheet/{LiveView,NowStrip,RunSheet*,WhosHere,Tray,FinishJam,DisplayPicker,tonight*,liveSheet}*,
  resources/js/features/display/**, resources/js/components/CornerAction*, resources/js/lib/liveCorner.ts
  - frontend/screens/live.md

- resources/js/features/{home,parts,songbook,people,you,tips}/**, resources/js/features/sets/{SetsView,SearchResults}*
  - frontend/screens/pages.md

- resources/js/components/**
  - frontend/design-system.md
  - frontend/copy-and-language.md

- app/Filament/**, app/Providers/Filament/**
  - frontend/back-office-filament.md
  - domain/permissions-and-abilities.md

- tests/**
  - workflows/testing-and-validation.md

## Task-based map
- Permissions, roles or who can do what:
  - domain/permissions-and-abilities.md
- Anything on the sheet (sets, songs, slots, attendance):
  - domain/core-model.md
  - domain/permissions-and-abilities.md
  - api/concurrency-realtime-offline.md
- Live updates, conflicts or poor signal:
  - api/concurrency-realtime-offline.md
  - frontend/data-fetching.md
- Guests, sign-up, login or accounts:
  - api/authentication-and-guests.md
  - domain/core-model.md
- Songbook, song lookup or matching:
  - domain/songbook.md
- Importing v1 data:
  - domain/data-import.md
  - domain/songbook.md
- Any screen, label or message a user reads:
  - frontend/copy-and-language.md
  - frontend/design-system.md
  - the `frontend/screens/` file for that screen
- A jam's sheet, a set's page, the jam and set cards, parts, asking or swapping:
  - frontend/screens/sheet.md
- A jam on its day or while it's on: ticking off, live view, run sheet, Live button, checking in, displays:
  - frontend/screens/live.md
- Home, Parts you could play, the Sets page, the songbook list, Search everything, About you, intro tips:
  - frontend/screens/pages.md
- A new feature:
  - core/product-principles.md (feature-fit test first)
  - frontend/back-office-filament.md (back office or the app?)
- Admin screens, settings or anything about the app itself:
  - frontend/back-office-filament.md

## Keeping the rules readable (agreed 2026-12-29)
- A decision about one screen goes in that screen's `frontend/screens/` file, not in
  `design-system.md`, which keeps only what holds across screens (the look, shared building blocks).
- Each rule file starts with a Contents line naming its sections; add to it when adding a section.
- Keep a file under about 5,000 words. When one grows past that, split it by topic and update this
  index in the same change.
