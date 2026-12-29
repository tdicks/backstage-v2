# Rules Folder

Operational rules for building Backstage v2. Start with `index.md`.

- `core/`: product principles and project baseline. Always loaded.
- `domain/`: the core model, permissions, songbook, notifications, data import.
- `api/`: API conventions, authentication and guests, concurrency, realtime and offline.
- `frontend/`: SPA architecture, data fetching, design system, copy and language, back office.
- `frontend/screens/`: what particular screens do: a jam's sheet, the night itself, the main pages.
- `workflows/`: testing and validation.

Keep each file short and actionable. A rule states what to do and, briefly, why. Long-term plans
belong in the roadmap, not here.
