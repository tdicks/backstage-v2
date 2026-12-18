# Project Baseline

## Stack
- Laravel 13, PHP 8.4, Pest, Pint, Laravel Boost.
- Laravel Sanctum (SPA cookie auth), Laravel Reverb (websockets), Scramble (OpenAPI).
- React + TypeScript (strict), TanStack Query, TanStack Router, Radix + shadcn/ui on Tailwind 4,
  Heroicons, Laravel Echo.
- Vitest + Testing Library for components; Pest browser tests for journeys.

## Where things go
| What | Where |
| --- | --- |
| Business rules (one class per action, e.g. `TakeSlot`, `RubOutSong`) | `app/Actions/<Area>/` |
| API controllers (thin) | `app/Http/Controllers/Api/V1/` |
| Validation | `app/Http/Requests/` (Form Requests, never inline) |
| API output | `app/Http/Resources/V1/` |
| Authorization | `app/Policies/` |
| Broadcast events | `app/Events/` |
| Songbook matching | `app/Support/Songbook/` |
| v1 importer | `app/Import/` and `app/Console/Commands/Import/` |
| SPA | `resources/js/` (see `frontend/spa-architecture.md`) |

## Conventions
- Use `php artisan make:*` with `--no-interaction` to create files.
- Follow nearby code before introducing new structure. Reuse before adding.
- Controllers never hold business rules; the SPA never holds permission rules.
- Explicit return types and parameter types everywhere; PHPDoc array shapes for arrays.
- Prefer PHPDoc over inline comments; comment only what is not obvious.

## Approved dependencies
Approved 2026-11-15. Install when needed without asking again. Anything else needs approval.

| Package | Ecosystem | Purpose |
| --- | --- | --- |
| `laravel/sanctum` | Composer | SPA cookie authentication |
| `dedoc/scramble` | Composer (dev) | OpenAPI spec from controllers, requests, resources |
| `pestphp/pest-plugin-browser` | Composer (dev) | Browser and multi-user tests |
| `laravel/reverb` | Composer | Websocket server |
| `react`, `react-dom` | npm | UI library |
| `typescript`, `@types/react`, `@types/react-dom`, `@vitejs/plugin-react` | npm (dev) | Types and JSX build |
| `@tanstack/react-query` | npm | Server-state cache and mutations |
| `@tanstack/react-router` | npm | Type-safe routing (chosen 2026-12-18) |
| Radix UI + shadcn/ui, `class-variance-authority`, `clsx`, `tailwind-merge` | npm | Accessible UI primitives |
| `@heroicons/react` | npm | Icons |
| `openapi-typescript`, `openapi-fetch` | npm (dev / runtime) | Types and client from the OpenAPI spec |
| `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom` | npm (dev) | Component tests |
| `laravel-echo`, `pusher-js` | npm | Websocket client |
| `pestphp/pest`, `pestphp/pest-plugin-laravel` | Composer (dev) | Test framework (approved 2026-12-18) |
| `@tanstack/router-plugin` | npm (dev) | Route tree generation for file-based routes (approved 2026-12-18) |
| `@testing-library/jest-dom` | npm (dev) | DOM matchers for Testing Library (approved 2026-12-18) |
| `playwright` | npm (dev) | Browser engine for Pest browser tests (approved 2026-12-18) |
| `@fontsource-variable/inter`, `@fontsource-variable/space-grotesk` | npm | Self-hosted body and display fonts, bundled by Vite (approved 2026-12-18) |

TypeScript is pinned to 5.x: TypeScript 7 has no JavaScript API, which `openapi-typescript` needs.

Not yet approved (ask first): a TanStack Query persistence package for the offline queue, any
fuzzy-matching library for the songbook, any state-management library.

## Safety
- No new top-level directories, no dependency changes, no documentation files without approval.
- No destructive migrations or commands against shared data without approval.
