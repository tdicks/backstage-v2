# Product Principles

Backstage is **a sign-up sheet in everyone's hand**. Every screen and every behaviour should feel
like using the paper sheet at a jam, made smarter. These principles override convenience.

## The principles
1. **Things simply happen.** Tapping a gap puts your name down. Typing a set name names the set.
   No modals, pop-ups, forms or Submit buttons for everyday actions. Changes save as you go. The only full-screen layers are the Run sheet and Search everything (agreed 2026-12-26).
2. **Pencil and eraser.** All editing happens in place on the sheet. Adding a set, song or part is
   writing on a blank line; removing one is rubbing it out.
3. **Undo instead of "Are you sure?"** Anything that can be put back offers Undo for a few seconds.
4. **Confirm only what can't be undone.** Deleting a jam, deleting an account and clearing a whole
   sheet get a confirmation step. This is the only place a dialog is allowed. Add to the list only
   with the owner's approval.
5. **Permissions feel natural.** You write your own name in empty slots. A set's owner decides
   what's on their set. To get someone else's slot, you ask them. Controls you can't use aren't
   shown.
6. **Everyone sees the same sheet.** Changes reach every copy straight away. If two people go for
   the same slot, the first gets it and the other is told who did.
7. **Phone first.** Most use is on a phone at a venue with poor signal. Updates are small, changes
   show instantly and save when the connection returns. A quiet marker shows when signal is a
   problem; never a blocking error.
8. **Plain words.** The app talks the way people talk about a sign-up sheet, never in database
   terms. See `frontend/copy-and-language.md`.
9. **One place for everything.** Each thing (a jam, a set, a song, a person) has one home and looks
   and behaves the same wherever it appears.
10. **Join in seconds.** A newcomer can put their name down with nothing but their name. An
    account comes later.
11. **Readable on a dark stage.** The night's views are dark and high-contrast by default,
    and still look like the same sheet.

## The places
Five places, and nothing else at the top level: **Home**, **Jams**, **Sets**, **Songbook**,
**You**. The live view and checking in ("I'm here", Who's here) are modes of a jam's sheet, not separate places. Directory,
settings, help and admin live under You.

## Feature-fit test
Before building any new feature, answer these. If they can't be answered, stop and ask.
1. Where would this be on paper?
2. Which core thing or link does it belong to (see `domain/core-model.md`)?
3. Which of the five places does it appear in?
4. Can it happen in place, without a modal or a new page?
5. What words would someone at a jam use for it?
6. Does it replace something, or add a second way to do the same thing? Prefer replacing.
