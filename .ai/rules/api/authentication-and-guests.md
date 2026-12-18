# Authentication and Guests

## Accounts
- Sanctum in SPA (stateful cookie) mode on the same origin. No API tokens in the browser.
- Login by password or social login (carried over from v1), and account creation by email.
- New accounts confirm their email address from an emailed link before the account exists or
  before anything moves to it.
- The SPA bootstraps with `GET /api/v1/me` (person, roles, preferences, whether they're a guest).

## Guests
- A guest session is device-bound (cookie) and scoped to one jam.
- Opening a jam's link or QR code shows the sheet without signing in.
- Tapping a gap asks only for a name, creates the guest Person and the guest session, and puts the
  name down in the same request.
- Guests may: read their jam's sheet, put their own name down, take it off. Nothing else. Enforce
  this in policies, not just in the UI.
- When the host ends the jam (closes its session), every guest session for that jam stops working (checked
  on each request, not by a timer). There is deliberately no time-based fallback for now.
- A guest creates an account by giving an email address and confirming it; their slots and
  attendance move to the account in one transaction.
- A host or set owner can write in a guest name for someone without a phone. That guest has no
  session.

## Limits
- Rate-limit guest creation and email sending per device and per IP.
- Public routes are only: the jam sheet for a valid jam link, login, account creation and email
  confirmation.
