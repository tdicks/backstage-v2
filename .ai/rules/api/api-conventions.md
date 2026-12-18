# API Conventions

## Shape
- All endpoints live under `/api/v1` in `routes/api.php`, named `api.v1.<resource>.<action>`.
- Controllers in `App\Http\Controllers\Api\V1` are thin: authorize (via the action), validate
  (Form Request), call one action, return a resource. No business rules, no queries beyond loading
  what the resource needs.
- Validation always lives in a Form Request.
- Responses always go through an API Resource in `App\Http\Resources\V1`. Never return a model or
  an ad hoc array.
- Resources the UI can act on include `abilities` (`domain/permissions-and-abilities.md`) and, for
  mutable models, `version`.

## Status codes and errors
- 200 read/update, 201 create, 204 delete with no body.
- 403 when not allowed, 404 when not found or not visible to this person.
- 409 when the client's `version` is stale; the body is the current resource
  (`api/concurrency-realtime-offline.md`).
- 422 uses Laravel's default validation shape. One error format everywhere.
- Error messages a user may see use sheet words.

## Lists and loading
- One pagination envelope (Laravel's resource collection `data`/`links`/`meta`).
- Eager load what a resource uses. Tests assert no lazy loading (`Model::preventLazyLoading()` is
  on outside production).
- Keep payloads small: the sheet sends what the screen shows, not whole object graphs.

## Types
Scramble generates the OpenAPI spec from controllers, requests and resources; the SPA's types come
from it. Annotate resources so the spec is exact, and regenerate types in the same change as an API
change.

## Tests
Every endpoint gets Pest feature tests in `tests/Feature/Api/V1/`: the happy path, each refusal
(403/404/409/422), and the `abilities` payload for the roles and states involved.
