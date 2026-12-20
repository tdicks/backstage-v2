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
  - frontend/design-system.md
  - frontend/copy-and-language.md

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
- A new feature:
  - core/product-principles.md (feature-fit test first)
  - frontend/back-office-filament.md (back office or the app?)
- Admin screens, settings or anything about the app itself:
  - frontend/back-office-filament.md
