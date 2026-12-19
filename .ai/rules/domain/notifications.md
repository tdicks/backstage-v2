# Notifications

Notifications are catalog-driven so every type gets defaults, admin controls and user preferences
the same way. v1 had 25 types; v2 rebuilds the catalog around the sheet rather than copying it.

## How it works now (built)
- **Home is the inbox** (user decision: what someone needs to know first, then what might
  interest them). Order: Needs you, Since you last looked, Your next jam, Gaps you could fill.
- **Needs you** is worked out live from the sheet (`App\Support\Home::needsYou`): swap asks for
  your part and asks to play, on sets not yet played. Nothing is stored for it, so an answered or
  withdrawn ask simply isn't there. The Home tab shows the count. Answered on Home with the
  sheet's words and Undo; an answered line stays, in words, until you leave Home.
- **Notices** (`notices` table, `App\Models\Notice`, `App\Enums\NoticeType`) are the news that
  needs no answer, shown under "Since you last looked" until "Clear" (`POST home/seen`). Words
  are written from the stored data when shown, so grouped notices can grow.
- Send only through `App\Support\Notices`, from the **action** that caused it, never a
  controller or the SPA. It never tells the actor, guests or former members. Every notice has a
  `key` naming what it's about; an Undo calls `retract(key)` to take back an unseen notice, and a
  name put on and straight off again (`retractRecent`, 10 minutes) is a slip, not news.
- Sign-ups on your set within 30 minutes join one unseen notice ("Jo, Ana and 2 others signed up
  on Priya's set"). Runners = owner and helpers.
- New jams go only to **active members**: joined, said Going to, or played at a jam in the last
  six months (user decision). Moved or cancelled jams go to everyone going or on a part.
- Five groups (`NoticeType::group()`): asks, answers, parts, sets, jams; these are what phone
  and email switches will be per group on You › Notifications.
- **Next:** phone notifications (web push; needs dependency approval for
  laravel-notification-channels/webpush; iPhone needs Backstage added to the home screen), for
  asks and being taken off a part, with the settings page. Then email (one digest for asks still
  waiting after an hour) once Laravel Cloud email is set up.

## Adding a type
1. Check an existing type doesn't already cover it. Prefer reuse.
2. Ask the feature-fit question for it: would someone at a jam want to be told this? Internal
   noise does not get a type.
3. Add a case to `NoticeType` with its group and words, and send it from the action through
   `Notices` with a key an Undo can retract.
4. Never notify a person about something they just did themselves (`Notices` enforces it).
5. If it should appear live, it also goes out on the person's private channel
   (`api/concurrency-realtime-offline.md`).

## Copy
Notification text uses sheet words (`frontend/copy-and-language.md`): "Sam asked to swap your
bass on Superstition", not "Slot transfer proposal received".

## Tests
Cover the catalog entry, default preferences, the send path from the action, and suppression when
the actor is the recipient.
