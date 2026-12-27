# Testing and Validation

Every change is tested. Run the smallest scope that proves it, then the checks for what changed.

## Which tests
| Change | Test |
| --- | --- |
| Action, policy, model | Pest feature test of the action, including refusals |
| API endpoint | Pest feature test in `tests/Feature/Api/V1/` (status codes, `abilities`, `version`) |
| Songbook normaliser | Pest unit tests with real titles |
| Importer | Pest tests against a test `legacy` schema (`domain/data-import.md`) |
| Non-trivial component or hook | Vitest + Testing Library, next to the file (`*.test.tsx`) |
| A user journey, realtime or offline behaviour | Pest browser test in `tests/Browser/` |

Use factories and their states for test data. Test behaviour people see, not implementation.

## Commands
- PHP tests: `php artisan test --compact --testsuite=Feature,Unit <file or --filter>` (always pass
  `--testsuite`, or the browser suite is picked up and the run hangs)
- PHP style (when PHP changed): `vendor/bin/pint --dirty --format agent`
- Types (when TS changed): `npm run typecheck`
- Component tests: `npm test` (or `npx vitest run <path>`)
- Browser tests: `php artisan test --compact tests/Browser/<file>` (needs `npm run build` first)
- API types (when the API changed): `npm run api:types`, and commit the regenerated files
- Build (when frontend changed): `npm run build`

Feature and browser tests send a `Referer` of the app's own URL so Sanctum treats them as SPA
(cookie) requests; this is set up in `tests/Pest.php`.

## Definition of done
- Tests for the change pass, plus the checks above for the file types touched.
- New screens pass the feature-fit test and use the shared building blocks.
- Screens people see pass the Design check at the top of `frontend/design-system.md` (mock-up and built screen).
- No new dependency, top-level folder or documentation file without approval.
