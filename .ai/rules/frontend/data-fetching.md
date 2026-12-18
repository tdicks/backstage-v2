# Data Fetching

## One client
All requests go through the client in `lib/api/` (generated from the OpenAPI spec). It handles the
CSRF cookie, the `version` field, 409 and 422 responses, and the offline queue. Never call `fetch`
directly from a component.

## Query keys
Keys are arrays starting with the resource, then ids, then filters:
`['jam', jamId]`, `['jam', jamId, 'sets']`, `['set', setId]`, `['songbook', { search }]`,
`['me']`. Each feature exports its key factory; nothing builds keys inline. The realtime map in
`lib/realtime/` uses the same factories.

## Mutations
- Everyday actions are optimistic: update the cache immediately, roll back on error.
- Send the `version` the cache holds. On 409, replace the cache with the server's resource and tell
  the person what changed (e.g. "Sam got there first").
- On 422, show the message next to the thing being edited.
- After a mutation settles, invalidate the affected keys.
- Mutations go through the offline queue so they survive losing signal
  (`api/concurrency-realtime-offline.md`).

## Loading and errors
- Screens show the last known data while refetching. No full-screen spinners after first load.
- First load shows a skeleton of the sheet, not a spinner.
- Errors appear where the problem is, in sheet words. Connection problems only change the quiet
  connection marker.
