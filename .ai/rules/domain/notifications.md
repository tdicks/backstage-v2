# Notifications

Notifications are catalog-driven so every type gets defaults, admin controls and user preferences
the same way. v1 had 25 types; v2 rebuilds the catalog around the sheet rather than copying it.

## Adding a type
1. Check an existing type doesn't already cover it. Prefer reuse.
2. Ask the feature-fit question for it: would someone at a jam want to be told this? Internal
   noise does not get a type.
3. Add it to the catalog (`app/Support/NotificationTypeCatalog.php`): key constant, label,
   short description, category, and defaults for each channel (in-app, email, push), plus
   `admin_only` / `is_user_configurable` where needed.
4. Send it from the **action** that causes the event, never from a controller or the SPA.
5. Check effective preferences (admin setting, user channel setting, snooze) at send time.
6. Never notify a person about something they just did themselves.
7. If it should appear live, it also goes out on the person's private channel
   (`api/concurrency-realtime-offline.md`).

## Copy
Notification text uses sheet words (`frontend/copy-and-language.md`): "Sam asked to swap your
bass on Superstition", not "Slot transfer proposal received".

## Tests
Cover the catalog entry, default preferences, the send path from the action, and suppression when
the actor is the recipient.
