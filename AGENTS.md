# Backstage v2

Backstage is a sign-up sheet for music jams. Imagine the paper sheet passed around a jam, except
everyone has it on their phone or tablet, and it is passed around before the jam too so sets can be
organised in advance.

This repository is a fresh build: a Laravel JSON API plus a React single-page app. It replaces
Backstage v1 (`tdicks/backstage`, Blade + Alpine), whose data is imported. v1 is a reference for
what users need, not for how to build it.

## Before you plan or edit anything
1. Open `.ai/rules/index.md`. It maps file globs and task types to rule files.
2. Read every rule file that matches the paths or task in scope, plus the "Always load" list.
3. Run `grep -rin '<keyword>' .ai/rules` to catch rules a path match misses.
4. Follow them. If two rules conflict, this file wins, then `core/product-principles.md`, then the
   more specific rule. Ask when it is still unclear.

## Standing constraints
- Do not add or change dependencies unless they are in the approved list in
  `.ai/rules/core/project-baseline.md`. Ask first for anything else.
- Do not create new top-level directories without approval.
- Only create documentation files when asked. Rule files under `.ai/rules` count as documentation.
- Do not run destructive migrations or Artisan commands against shared databases without approval.
  The importer never writes to the v1 database.
- Every change is tested. See `.ai/rules/workflows/testing-and-validation.md`.

## Branching
During early development, commit and push straight to `main`. Pull requests start once there is a
stable foundation and separate test environments; this section will change when that happens.

Every push to `main` deploys to Laravel Cloud, so try out new UI and interaction ideas as a mock-up
(an artifact) and agree them before writing the code.

## Product source of truth
The "Backstage Design Brief" (Claude Doc) holds the product design. The rules in `.ai/rules` are
the parts of it that code must follow. When a rule and the brief disagree, ask.
