# Authentication and Guests

## Accounts
- Sanctum in SPA (stateful cookie) mode on the same origin. No API tokens in the browser.
- Login by password or social login (carried over from v1), and account creation by email.
- **Two ways to join** (user decision 2026-12-19, `POST /api/v1/register`). Name, email (one
  account per address, ignoring case; stored lower case) and a password of at least 8 characters;
  logged in straight away, then "What do you play?" (optional, `PUT /api/v1/me/parts`).
  - **On your own:** the account is **locked out** until the emailed link is tapped. It can only
    see `GET me`, `GET parts`, `PUT me/parts`, resend the link, fix the address (`PUT me/email`)
    and log out; everything else answers 403 with `reason: email_unconfirmed` (`confirmed`
    middleware, `EnsureEmailConfirmed`). The SPA shows `/confirm-email` instead of the five places.
  - **With a member's invite** (`?invite=` on `/join`, from You › Invite someone): straight in, with
    **two weeks** to confirm (`User::INVITED_DAYS_TO_CONFIRM`), a yellow nudge on Home and You, then
    locked out like the above until confirmed. The inviter is told ("Sam joined with your invite").
  - `User::isLockedOut()` / `notLockedOut` scope are the one rule. Locked-out accounts aren't told
    anything and aren't offered in Who's playing? picks.
- **Invites** (`App\Support\Invites`): any member with a confirmed email (and `can_invite`, an admin
  switch) has one code per night, the same for everyone they show it to, lasting until 4am the next
  morning in `config('app.jam_timezone')`. Nothing is stored; the code is HMAC-signed with the app
  key and names the inviter, so every invited account remembers who invited it
  (`invited_by_user_id`). A host's jam-night door code is still to be decided (planner).
- **Email links** are signed web routes (`email/confirm/{user}/{hash}`, `email/change/{user}/{hash}`,
  a day each) that log in on that device and hand over to the SPA (`/?confirmed=1`,
  `/you/details?email=changed`). Members imported from v1, and everyone who joined before this,
  count as confirmed.
- **Forgotten password**: `POST forgot-password` answers the same whether or not the account exists;
  the link opens `/reset-password` and works once, for an hour. A new password (reset or changed on
  You › Your details, which asks for the current one) logs out every other device
  (`App\Support\Sessions::keepOnly`). Resetting also confirms the email.
- **Changing your email**: once confirmed, the new address goes to `pending_email` and only takes
  over when its link is tapped; the old address is told and other devices log out. Not yet
  confirmed, it's a typo fix: the address changes and the link goes again.
- **Emails** are `App\Notifications\Account\*` (queued, `resources/views/emails/account*.blade.php`):
  plain words, the steel blue strip, one button. Sending is one a minute and six an hour per account
  or address (`throttle:emails`). `MAIL_MAILER=log` until a mail service is chosen.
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
