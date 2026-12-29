/**
 * Intro tips (agreed 2026-12-29, wording doc https://claude.ai/artifact/MUGA369GERkdDhKQzNYuwe): the
 * pages people land on most, each with one to three tips shown in order. Plain words about what
 * someone can do, never the names of buttons. A page here must also be in the server's TipPage.
 */
export type TipPage = 'home' | 'jam' | 'set' | 'songbook';

export const pageTips: Record<TipPage, string[]> = {
    home: [
        "Welcome to Backstage. This is where you'll find what needs you: your next jam, and songs that still need someone on what you play.",
        'Looking for something? You can search for any jam, set, song or person from here.',
    ],
    jam: [
        "This is the plan for the night. Each set is a group's turn on stage, with the songs they'll play and who's playing what.",
        'See a song that needs someone on what you play? Open the set and put your name down.',
        'Fancy running your own set? Start one at the bottom of the page: give the set a name, then add some songs.',
    ],
    set: [
        'Any gap on a song is up for grabs. Tap one on something you play to put your name down, and tap your name if you need to drop out.',
        'Open a song to find its lyrics, chords and a recording to play along with.',
        "Anything in red needs sorting, such as someone down to play who isn't coming to the jam.",
    ],
    songbook: [
        "Every song anyone has added lives here. The standards are songs most of us know, so they're good picks when a set needs filling.",
        'Open a song and mark what you can play on it. People putting a set together can then see who knows the song.',
    ],
};

/** Home asks once. */
export const tipsQuestion = 'Would you like tips as you find your way around?';

/** After No thanks: where the tips are, once. */
export const noThanksReply = "No problem. If you change your mind, the question mark by a page's title shows that page's tips, and You › Preferences turns tips on.";
