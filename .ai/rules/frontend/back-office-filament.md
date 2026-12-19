# Back office (Filament) vs the app

Decided by the user 2026-12-19. Filament 5 (Livewire 4) runs the back office at `/admin`
(`App\Providers\Filament\AdminPanelProvider`); the React app is everything else.

## Where a feature goes
- **Back office, in Filament:** admin work done away from a jam, and anything about the app itself.
  For example: members (roles, the invite switch, locked-out accounts), merging duplicate parts or
  songs, part clashes, matching written-in guest names to members, app settings, test email and
  test phone notifications, announcements.
- **The app:** anything done at or around a jam, on a phone: jams, venues, sets, the sheet, and
  members' own things (You).
- **Both, when it's quick and in context:** a small admin action that belongs where you're already
  looking can also sit in the app, e.g. marking a song as a standard from the songbook. The same
  action (`app/Actions/**`) backs both; never two versions of the rule.
- Unsure? If it would only ever be done at a desk, it's back office.

## Building in Filament
- Admins only, with a confirmed email (`User::canAccessPanel`); policies still apply to each
  resource. Filament has its own log-in at `/admin/login`.
- Changes go through the existing actions, not raw model saves, so notices, versions and rules
  hold. Use Filament's table, filters and bulk actions; don't build custom React screens for these.
- Strict models stay on: eager load what a table shows (`modifyQueryUsing`, `->with()`), and use
  `withCount` for counts.
- Nothing about members goes to outside services: avatars are initials drawn locally
  (`App\Filament\AvatarProviders\InitialsAvatar`).
- The SPA catch-all route in `routes/web.php` leaves `admin/`, `filament/` and `livewire*` alone.
  Filament's assets are published by `filament:upgrade` on `composer install` (git-ignored).
- Copy can be plain admin language; the steel desk look and the no-modals rule are for the app.
  Filament's modals and confirmations are fine in the back office.
- Test each resource with Pest (Livewire's `livewire()` helper or HTTP), plus a browser test for
  anything with a multi-step flow.
