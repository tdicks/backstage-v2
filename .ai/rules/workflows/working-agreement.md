# Working Agreement

How work on v2 runs day to day (agreed with the owner, 2026-12). Read at the start of every
session; this replaces re-explaining it in chat.

## Shipping
- Early phase: commit and push straight to `main`. No pull requests unless asked. Every push
  deploys to Laravel Cloud, so only push work that has passed the checks below.
- Commit messages say what changed for people, in a short title and body.
- Check CI once, after the push: `gh api repos/tdicks/backstage-v2/commits/<sha>/check-runs --jq
  '.check_runs[] | "\(.name) \(.status) \(.conclusion)"'` (about 4 minutes).

## Mock up first
- Any change people see in the app gets a mock-up before code: a small HTML page built with the
  app's compiled CSS (copy `public/build/assets/app-*.css` as `app.css`), shared as an Artifact.
  Build once the owner agrees. Record the agreed design and mock-up link in
  `frontend/design-system.md`.
- Before sharing a mock-up, go through the Design check at the top of `frontend/design-system.md`
  and fix or point out anything that doesn't match.
- The back office (Filament) does not need mock-ups.
- Fewer words: prefer a button or icon to a sentence, and drop words the screen already shows.

## Product rules to keep in mind
- No modals in the app; pencil and eraser editing with Undo instead of "Are you sure?".
  Type-to-confirm only for things that can't be undone.
- The back office is for corrections and overrides. Admins follow the same rules as everyone in
  the app; show a note when an override breaks a rule, but let it through.
- Nobody is notified about something they did themselves.
- Use they/them for people in copy, mock-ups and notes.

## Checks before a push
- Any change people see: screenshot the built screen in the app (phone size, and wide where the
  layout changes) and go through the Design check at the top of `frontend/design-system.md`, item
  by item. Mention any miss when reporting the change.
- PHP: `timeout 250 php artisan test --compact --testsuite=Feature,Unit [--filter=X]`. Always pass
  `--testsuite`: without it the browser suite is picked up and the run hangs.
- PHP style: `vendor/bin/pint --dirty --format agent`.
- JS: `npx tsc --noEmit`, `npx vitest run`.
- Browser: `npm run build`, then `vendor/bin/pest tests/Browser` (kill leftover Playwright
  processes afterwards).
- API changed: `npm run api:types` and commit the generated files. Give Scramble exact types
  (typed private helpers, explicit `match` for enums) so the generated types aren't loose.
- JS formatting: `npx --yes prettier@3 --single-quote --tab-width 4 --print-width 160 --write
  <files>`, only on files that were already Prettier-clean (check with
  `git show HEAD:<file> | npx prettier@3 ... --stdin-filepath <file> --check`). Don't reformat a
  whole file that wasn't.

## Limits
- No new dependencies, top-level folders or documentation files without approval.
- Don't delete tests without approval.
- No destructive commands against shared data without approval.
- The v1 app (`tdicks/backstage`) is reference only: never write to it, never commit v1 data.
- Never commit `.env` (it holds the VAPID private key) or put secrets in chat.
- Nothing about members goes to outside services.

## Keeping sessions cheap
- Batch related steps; run the smallest test scope that proves a change, then the full suites
  once before pushing.
- Screenshot a mock-up once per round, not after every tweak.
- Start a fresh session per feature; the rules here carry over so the chat doesn't have to.
- The task tracker lives at https://claude.ai/artifact/JoPDLVVodVwtgeXVWwvouW (collection `tasks`).
