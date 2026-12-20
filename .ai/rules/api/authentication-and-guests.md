# Authentication and Guests

## Accounts
- Sanctum in SPA (stateful cookie) mode on the same origin. No API tokens in the browser.
- Login by password or social login (carried over from v1), and account creation by email.
- **Two ways to join** (user decision 2026-12-19, `POST /api/v1/register`). Name, email (one
  account per address, ignoring case; stored lower case) and, on your own, a password of at least 8
  characters; logged in straight away, then "What do you play?" (optional, `PUT /api/v1/me/parts`).
  - **On your own:** the account is **locked out** until the emailed link is tapped. It can only
    see `GET me`, `GET parts`, `PUT me/parts`, resend the link, fix the address (`PUT me/email`)
    and log out; everything else answers 403 with `reason: email_unconfirmed` (`confirmed`
    middleware, `EnsureEmailConfirmed`). The SPA shows `/confirm-email` instead of the five places.
  - **With a member's invite** (`?invite=` on `/join`, from You › Invite someone): **name and email
    only, no password** (user decision 2026-12-19; `users.password` is nullable, `has_password` on
    `MeResource`). Straight in, with
    **two weeks** to confirm (`User::INVITED_DAYS_TO_CONFIRM`), a yellow nudge on Home and You, then
    locked out like the above until confirmed. The inviter is told ("Sam joined with your invite").
    Once confirmed, the yellow nudge becomes "Choose a password" (You › Your details, no current
    password asked). Until then, another device means "Email me a link to log in". An account with
    no password can't log in with one.
  - `User::isLockedOut()` / `notLockedOut` scope are the one rule. Locked-out accounts aren't told
    anything and aren't offered in Who's playing? picks.
- **Invites** (`App\Support\Invites`): any member with a confirmed email (and `can_invite`, an admin
  switch) has one code per night, the same for everyone they show it to, lasting until 4am the next
  morning in `config('app.jam_timezone')`. Nothing is stored; the code is HMAC-signed with the app
  key and names the inviter, so every invited account remembers who invited it
  (`invited_by_user_id`). There's no jam-night door code: everyone checks themselves in from the app
  (user decision 2026-12-20).
- **Email links** are signed web routes (`email/confirm/{user}/{hash}`, `email/change/{user}/{hash}`,
  a day each) that log in on that device and hand over to the SPA (`/?confirmed=1`,
  `/you/details?email=changed`). Members imported from v1, and everyone who joined before this,
  count as confirmed.
- **"Email me a link to log in"** (the login page's link; `POST forgot-password`) covers a forgotten
  password and an invited member who never chose one. It answers the same whether or not the account
  exists; the link opens `/reset-password` ("Choose a password"), logs in and works once, for an hour. A new password (reset or changed on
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
- **No self-service guest sessions** (user decision 2026-12-19, replacing the earlier plan of a
  device-bound guest session per jam). Someone at the jam with a phone joins with a member's invite
  instead: a name and an email, no password, straight in.
- A host or set owner can still write in a guest name for someone without a phone. That guest is a
  Person with no account and no session.
- At the door the host or an admin can write a guest in ("+ Write in a guest" in Who's here); the
  same name on the same jam is the same guest, on the sheet or checked in.

## Limits
- Rate-limit account creation and email sending per account or address and per IP.
- Public routes are only: login, joining (with or without an invite), the invite check, "Email me a
  link to log in", choosing a password from that link, and the email links.
