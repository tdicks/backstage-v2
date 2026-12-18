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
- PHP tests: `php artisan test --compact <file or --filter>`
- PHP style (when PHP changed): `vendor/bin/pint --dirty --format agent`
- Types (when TS changed): `npx tsc --noEmit`
- Component tests: `npx vitest run <path>`
- Browser tests: `php artisan test --compact tests/Browser/<file>`
- API types (when the API changed): regenerate the OpenAPI spec and TypeScript types
- Build (when frontend changed): `npm run build`

## Definition of done
- Tests for the change pass, plus the checks above for the file types touched.
- New screens pass the feature-fit test and use the shared building blocks.
- No new dependency, top-level folder or documentation file without approval.
