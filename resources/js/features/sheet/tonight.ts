import { startTime } from '@/lib/dates';
import type { JamSheet, SheetSet, SheetSlot, SheetSong } from './queries';

export type Tonight = NonNullable<JamSheet['tonight']>;
export type SetTonight = Tonight['sets'][number];
export type Upcoming = { set: SheetSet; song: SheetSong };
export type Timings = NonNullable<JamSheet['timings']>;
export type SetTiming = Timings['sets'][number];

/** "1st", "2nd", "3rd", "4th"… */
export function ordinal(place: number): string {
    const tens = place % 100;
    const suffix = tens >= 11 && tens <= 13 ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[place % 10] ?? 'th');

    return `${place}${suffix}`;
}

/** Where each set stands tonight, by set id. Empty when the jam isn't on today. */
export function tonightBySet(sheet: JamSheet): Map<number, SetTonight> {
    return new Map((sheet.tonight?.sets ?? []).map((set) => [set.set_id, set]));
}

/** The sets in running order (the order they play, not where they sit on the sheet). */
export function setsInRunningOrder(sheet: JamSheet): { set: SheetSet; tonight: SetTonight }[] {
    const byId = new Map(sheet.sets.map((set) => [set.id, set]));

    return (sheet.tonight?.sets ?? []).flatMap((tonight) => {
        const set = byId.get(tonight.set_id);

        return set ? [{ set, tonight }] : [];
    });
}

export function isStillToCome(song: SheetSong): boolean {
    return song.played_at === null && !song.is_skipped;
}

/**
 * The song on now first, then everything still to come, in running order. On the set on now, songs
 * the host's ticks passed over aren't coming up (agreed 2026-12-25): they wait until the set goes on again.
 * Once every song on it is ticked, nothing on it is (it stays on stage until it's finished).
 */
export function upcoming(sheet: JamSheet): Upcoming[] {
    const nowId = sheet.tonight?.now?.set_song_id;
    const notGoing = setsNotGoing(sheet);

    return setsInRunningOrder(sheet)
        .filter(({ set, tonight }) => tonight.state === 'on_now' || (tonight.state === 'to_come' && !notGoing.has(set.id)))
        .flatMap(({ set, tonight }) => {
            if (tonight.state === 'on_now' && !nowId) {
                return [];
            }

            const from =
                tonight.state === 'on_now'
                    ? Math.max(
                          0,
                          set.songs.findIndex((song) => song.id === nowId),
                      )
                    : 0;

            return set.songs
                .slice(from)
                .filter(isStillToCome)
                .map((song) => ({ set, song }));
        });
}

/** A part and the songs it's on: "bass on Keelhauled, Hangover and Drink". */
export type PartOnSongs = { part: string; songs: string[] };

/**
 * What a set still needs (agreed 2026-12-25, mock-up https://claude.ai/artifact/UN6eR8PUXTDUfLpAcF71xA):
 * who isn't coming (definite) and, while the jam is on, who hasn't checked in yet (they may have
 * forgotten), each with their parts grouped across the songs; then the open parts, song by song.
 * Only songs still to come count.
 */
export type SetNeeds = {
    notComing: { name: string; parts: PartOnSongs[] }[];
    notInYet: { name: string; parts: PartOnSongs[] }[];
    open: { song: string; parts: string[] }[];
    /** How many songs were counted, so a part missing on all of them reads "Every song". */
    songCount: number;
};

export function needsOf(set: SheetSet, isLive: boolean, songs: SheetSong[] = set.songs.filter(isStillToCome)): SetNeeds {
    const people = new Map<string, { name: string; isNotComing: boolean; parts: PartOnSongs[] }>();
    const open: SetNeeds['open'] = [];

    for (const song of songs) {
        const missing = song.slots.filter((slot) => slot.person === null).map((slot) => slot.part.name.toLowerCase());

        if (missing.length > 0) {
            open.push({ song: song.title, parts: missing });
        }

        for (const slot of song.slots) {
            const person = slot.person;

            if (person === null || person.kind === 'guest' || person.kind === 'former') {
                continue;
            }

            const isNotComing = person.attendance === 'not_coming';

            if (!isNotComing && (!isLive || person.is_here)) {
                continue;
            }

            const key = String(person.id);
            const entry = people.get(key) ?? { name: person.kind === 'you' ? 'You' : person.name, isNotComing, parts: [] };
            const part = slot.part.name.toLowerCase();
            const onPart = entry.parts.find((each) => each.part === part);

            if (onPart) {
                onPart.songs.push(song.title);
            } else {
                entry.parts.push({ part, songs: [song.title] });
            }

            people.set(key, entry);
        }
    }

    const all = [...people.values()];

    return {
        notComing: all.filter((each) => each.isNotComing).map(({ name, parts }) => ({ name, parts })),
        notInYet: all.filter((each) => !each.isNotComing).map(({ name, parts }) => ({ name, parts })),
        open,
        songCount: songs.length,
    };
}

/**
 * The open parts by part, not by song (agreed 2026-12-25, mock-up https://claude.ai/artifact/T1pwMpPZexgYLnXNjDFQSH):
 * that's what goes on the mic ("We need a bassist for Muse!"). The biggest gap first.
 */
export function openByPart(needs: SetNeeds): { part: string; songs: string[]; isEverySong: boolean }[] {
    const parts = new Map<string, string[]>();

    for (const { song, parts: missing } of needs.open) {
        for (const part of new Set(missing)) {
            parts.set(part, [...(parts.get(part) ?? []), song]);
        }
    }

    return [...parts.entries()]
        .map(([part, songs]) => ({ part, songs, isEverySong: needs.songCount > 1 && songs.length === needs.songCount }))
        .sort((a, b) => b.songs.length - a.songs.length);
}

/**
 * Whether the run sheet is for you (agreed 2026-12-27): the host and admins, and whoever is on stage
 * while their set is on, as they tick its songs off there (without the running order, user decision
 * 2027-01-01). Everyone else's Live goes to the jam page.
 */
export function opensRunSheet(sheet: JamSheet): boolean {
    const { arrange, plan, aim, move_on, finish_jam } = sheet.abilities;

    return arrange || plan || aim || move_on || finish_jam;
}

/**
 * Whether you see the running order: the host and admins only (user decision 2027-01-01, mock-up
 * https://claude.ai/artifact/VhHqXHhfLoe8m3mDtpr7gZ). It can change until the host starts a set, so
 * members aren't told places, aims, what's next across sets, or when they're up in a later set.
 */
export function seesRunningOrder(sheet: JamSheet): boolean {
    return sheet.abilities.arrange || sheet.abilities.plan || sheet.abilities.aim;
}

/** The songs still to come that you may see: all of them for the host and admins, the set on stage's for everyone else. */
export function upcomingForYou(sheet: JamSheet): Upcoming[] {
    const list = upcoming(sheet);
    const onStage = sheet.tonight?.now?.set_id;

    return seesRunningOrder(sheet) ? list : list.filter((item) => item.set.id === onStage);
}

/**
 * The word for other people who aren't there (agreed 2026-12-28, mock-up
 * https://claude.ai/artifact/FyPpFnj3j6HqF1TA3TA87j): "not going" before the jam, "not coming" from
 * when check-in opens (an hour before) until it finishes, the moment "Are you going?" becomes "Are
 * you here?". Everyone sees the same word at the same moment. Never for your own answer.
 */
export type GoingWord = 'going' | 'coming';

export function goingWord(sheet: Pick<JamSheet, 'status' | 'door'>): GoingWord {
    return sheet.status === 'in_session' || (sheet.door ?? null) !== null ? 'coming' : 'going';
}

/** How many parts are open across a set's songs still to come. */
export function openPartsCount(needs: SetNeeds): number {
    return needs.open.reduce((count, song) => count + song.parts.length, 0);
}

/** "Jane not going" ("not coming" once check-in opens), "Bob not in yet", "2 open parts", "All here": a folded set's summary for the host. */
export function needsSummary(
    needs: SetNeeds,
    isLive: boolean,
    word: GoingWord = isLive ? 'coming' : 'going',
): { words: string; tone: 'problem' | 'quiet' | 'open' | 'ready' }[] {
    const names = (people: { name: string }[]) => people.map((person) => person.name).join(', ');
    const needed = openPartsCount(needs);
    const tags: { words: string; tone: 'problem' | 'quiet' | 'open' | 'ready' }[] = [];

    if (needs.notComing.length > 0) {
        tags.push({ words: `${names(needs.notComing)} not ${word}`, tone: 'problem' });
    }

    if (needs.notInYet.length > 0) {
        tags.push({ words: `${names(needs.notInYet)} not in yet`, tone: 'quiet' });
    }

    if (needed > 0) {
        tags.push({ words: `${needed} open ${needed === 1 ? 'part' : 'parts'}`, tone: 'open' });
    }

    return tags.length === 0 && isLive ? [{ words: 'All here', tone: 'ready' }] : tags;
}

function nameOn(slot: SheetSlot): string {
    return slot.person ? (slot.person.kind === 'you' ? 'You' : slot.person.name) : '';
}

/** Who's on: "You on bass · Jo on drums". Open parts are counted apart, by `openParts`. */
export function whosOn(song: SheetSong): string {
    return song.slots
        .filter((slot) => slot.person !== null)
        .map((slot) => `${nameOn(slot)} on ${slot.part.name.toLowerCase()}`)
        .join(' · ');
}

/** "4 open parts" on the song, or null when every part is taken (agreed 2026-12-24: a count, as on the Sets cards). */
export function openParts(song: SheetSong): string | null {
    const open = song.slots.filter((slot) => slot.person === null).length;

    if (open === 0) {
        return null;
    }

    return open === 1 ? '1 open part' : `${open} open parts`;
}

/** The first open part on a song, for "Then Ace of Spades · drums open". */
export function firstFree(song: SheetSong): string | null {
    const free = song.slots.find((slot) => slot.person === null);

    return free ? `${free.part.name.toLowerCase()} open` : null;
}

/** Your parts on a song, "rhythm guitar and vocals", or null when you're not on it. */
export function yourParts(song: SheetSong): string | null {
    const yours = song.slots.filter((slot) => slot.person?.kind === 'you').map((slot) => slot.part.name.toLowerCase());

    return yours.length > 0 ? yours.join(' and ') : null;
}

/**
 * The folded running order row's line for you: "You're on keys" (blue) and "1 open part" (amber),
 * over a set's songs still to come; null when neither applies.
 */
export function whatsInItForYouOnSet(set: SheetSet): { yours: string | null; open: string | null } | null {
    const songs = set.songs.filter(isStillToCome);
    const parts = [...new Set(songs.flatMap((song) => song.slots.filter((slot) => slot.person?.kind === 'you').map((slot) => slot.part.name.toLowerCase())))];
    const open = songs.reduce((count, song) => count + song.slots.filter((slot) => slot.person === null).length, 0);

    if (parts.length === 0 && open === 0) {
        return null;
    }

    return { yours: parts.length > 0 ? `You're on ${parts.join(' and ')}` : null, open: open === 0 ? null : open === 1 ? '1 open part' : `${open} open parts` };
}

/** When you're next up: how many songs away (0 is now), which song, set and part. */
export function yourNextTurn(list: Upcoming[]): { songsAway: number; set: SheetSet; song: SheetSong; part: string } | null {
    for (const [songsAway, item] of list.entries()) {
        const part = yourParts(item.song);

        if (part !== null) {
            return { songsAway, ...item, part };
        }
    }

    return null;
}

/** "You're on keys in 2 songs: Valerie, in Priya's set" */
export function yourTurnInWords(turn: NonNullable<ReturnType<typeof yourNextTurn>>, setOnNowId: number | undefined): string {
    if (turn.songsAway === 0) {
        return `You're on ${turn.part} now`;
    }

    const where = turn.set.id === setOnNowId ? '' : `, in ${turn.set.name}`;

    return turn.songsAway === 1
        ? `You're on ${turn.part} next: ${turn.song.title}${where}`
        : `You're on ${turn.part} in ${turn.songsAway} songs: ${turn.song.title}${where}`;
}

/** Each set's estimated times, by set id (agreed 2026-12-24). Empty once the jam has finished. */
/** Sets still to come whose owner said they aren't going: under "Not going", with no time, not up next. */
export function setsNotGoing(sheet: JamSheet): Set<number> {
    return new Set((sheet.timings?.sets ?? []).filter((timing) => timing.owner === 'not_going').map((timing) => timing.set_id));
}

export function timingsBySet(sheet: JamSheet): Map<number, SetTiming> {
    return new Map((sheet.timings?.sets ?? []).map((timing) => [timing.set_id, timing]));
}

/** "25 min", "1 hr", "1 hr 40 min". */
export function minutesInWords(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;

    if (hours === 0) {
        return `${rest} min`;
    }

    return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

/**
 * Whether a set is ready: "All 5 here" in green only when everyone on it is here (going, before
 * check-in opens) and no part is open; otherwise amber, e.g. "All 3 here · 2 open parts" or "3 of 4
 * here · Kim arrives around 10pm" (arrivals for the host and admins only). An owner not here yet
 * gets the benefit of the doubt (agreed 2026-12-28, mock-up https://claude.ai/artifact/V3R37d3XzyoimJNtSidoWW):
 * "Priya not here yet" ("Priya hasn't said" before check-in opens), in amber; one who said they
 * aren't going, "Dee Walsh not going", in red. "Not going" everywhere, as on "Are you going?".
 */
export function readiness(set: SheetSet, timing: SetTiming): { words: string; isReady: boolean; isProblem?: boolean } | null {
    if (timing.owner !== 'here') {
        const isYou = set.owner.kind === 'you';
        // Full names, as for everyone else who's missing ("Jane Smith not going").
        const name = set.owner.name;
        // Counting who's here means check-in is open: "not coming" from then.
        const word: GoingWord = timing.counts === 'here' ? 'coming' : 'going';

        if (timing.owner === 'not_going') {
            return { words: isYou ? 'You aren’t going' : `${name} not ${word}`, isReady: false, isProblem: true };
        }

        if (timing.counts === 'here') {
            return { words: isYou ? 'You aren’t here yet' : `${name} not here yet`, isReady: false };
        }

        return { words: isYou ? 'You haven’t said' : `${name} hasn’t said`, isReady: false };
    }

    const open = timing.open_parts > 0 ? `${timing.open_parts} open ${timing.open_parts === 1 ? 'part' : 'parts'}` : null;

    if (timing.of === 0) {
        return open ? { words: open, isReady: false } : null;
    }

    if (timing.here === timing.of) {
        const all = timing.of === 1 ? `All ${timing.counts}` : `All ${timing.of} ${timing.counts}`;

        return { words: open ? `${all} · ${open}` : all, isReady: open === null };
    }

    const arriving = timing.waiting?.find((person) => person.arriving_at !== null);
    const hint = arriving?.arriving_at ? ` · ${arriving.name.split(' ')[0]} arrives around ${startTime(arriving.arriving_at)}` : '';

    return { words: `${timing.here} of ${timing.of} ${timing.counts}${open ? ` · ${open}` : ''}${hint}`, isReady: false };
}

/** "Aimed at 21:15 · 10 min late", "· 10 min early" or "· on time"; null when it isn't aimed. */
export function aimInWords(timing: SetTiming): string | null {
    if (timing.aimed_at === null) {
        return null;
    }

    const aimed = `Aimed at ${timing.aimed_at}`;
    const off = timing.minutes_off_aim;

    if (off === null) {
        return aimed;
    }

    if (Math.abs(off) < 5) {
        return `${aimed} · on time`;
    }

    return `${aimed} · ${minutesInWords(Math.abs(off))} ${off > 0 ? 'late' : 'early'}`;
}

/** "Finishes about 23:15" and "48 min to spare" or "20 min over" against the jam's end. */
export function finishInWords(timings: Timings): { finishes: string; spare: string | null; isOver: boolean } | null {
    if (timings.finishes_at === null) {
        return null;
    }

    const spare = timings.spare_minutes;

    return {
        finishes: `Finishes about ${timings.finishes_at}`,
        spare: spare === null ? null : spare < 0 ? `${minutesInWords(-spare)} over` : `${minutesInWords(spare)} to spare`,
        isOver: spare !== null && spare < 0,
    };
}

/** Roughly when a song still to come starts ("21:10"), from the running order's estimates. */
export function songStartsAt(sheet: JamSheet, setSongId: number): string | null {
    for (const timing of sheet.timings?.sets ?? []) {
        const found = timing.songs.find((song) => song.set_song_id === setSongId);

        if (found) {
            return found.starts_at;
        }
    }

    return null;
}

/**
 * Estimated times are for the host and admins, to work out lengths (agreed 2026-12-24): sets move
 * around too much for anyone else to go by them. Aims and places are theirs too (`seesRunningOrder`).
 */
export function seesEstimates(sheet: JamSheet): boolean {
    return sheet.abilities.arrange || sheet.abilities.aim;
}

/**
 * A set card's place tonight, with its estimated time (agreed 2026-12-24): "2nd up · about 21:15",
 * and before the jam has started "2nd up · about 20:30 if we start on time". Always "about". Without
 * estimates (members): "2nd up", or "2nd up · aim 21:00".
 */
export function placeInWords(place: number, timing: SetTiming | undefined, isStarted: boolean, aimedAt: string | null = null): string {
    if (!timing?.starts_at) {
        return `${ordinal(place)} up${aimedAt ? ` · aim ${aimedAt.slice(0, 5)}` : ''}`;
    }

    return `${ordinal(place)} up · about ${timing.starts_at}${isStarted ? '' : ' if we start on time'}`;
}

/**
 * The Live pill's words (agreed 2026-12-24, mock-up https://claude.ai/artifact/7wEkUnNFy3b23t3DErJVwT):
 * "Black Dog · Opener", "Nothing on yet · Helloween up first", "Nothing on · Helloween played", or
 * "That's everything on the sheet". Whether something is on decides the dot.
 */
/**
 * A free jam (user decision 2027-01-02, mock-up https://claude.ai/artifact/FhzqNMG2stYsT1C9d15KyX):
 * a set with a length and no songs, for people who sorted something out between themselves.
 */
export function isFreeJam(set: SheetSet): set is SheetSet & { free_jam: NonNullable<SheetSet['free_jam']> } {
    return set.free_jam !== null && set.free_jam !== undefined;
}

/** A set with something left to play: a song still to come, or a free jam's turn. */
export function hasSomethingToPlay(set: SheetSet): boolean {
    return isFreeJam(set) || set.songs.some(isStillToCome);
}

/** The first set to play when nothing's on, free jams included: the one Start puts on. */
export function firstToPlay(sheet: JamSheet): SheetSet | null {
    const notGoing = setsNotGoing(sheet);

    return setsInRunningOrder(sheet).find(({ set, tonight }) => tonight.state === 'to_come' && !notGoing.has(set.id) && hasSomethingToPlay(set))?.set ?? null;
}

/** "4 min left" or "3 min over" for a free jam on stage since `since`, by `now`. */
export function freeJamTimeLeft(minutes: number, since: string, now: Date = new Date()): { words: string; isOver: boolean } {
    const ran = Math.floor((now.getTime() - new Date(since).getTime()) / 60000);
    const left = minutes - ran;

    return left >= 0 ? { words: `${left} min left`, isOver: false } : { words: `${-left} min over`, isOver: true };
}

/** "Played · 18 min", "About 15 min": a free jam's line on the sheet and in the order. */
export function freeJamLength(set: SheetSet & { free_jam: NonNullable<SheetSet['free_jam']> }): string {
    if (set.mark === 'skipped') {
        return 'Skipped';
    }

    if (set.free_jam.ran_minutes !== null) {
        return `Played · ${set.free_jam.ran_minutes} min`;
    }

    return set.mark === 'played' ? 'Played' : `About ${set.free_jam.minutes} min`;
}

export function liveInWords(sheet: JamSheet): { words: string; isOn: boolean } {
    const list = upcoming(sheet);
    const onStage = sheet.tonight?.now;
    const now = onStage?.set_song_id ? list[0] : undefined;

    if (now) {
        return { words: `${now.song.title} · ${now.set.name}`, isOn: true };
    }

    // Every song ticked, waiting for the host to say it's finished.
    const stageSet = onStage ? sheet.sets.find((set) => set.id === onStage.set_id) : undefined;

    if (stageSet) {
        return { words: stageSet.name, isOn: true };
    }

    const upFirst = firstToPlay(sheet);
    const lastPlayed = setsInRunningOrder(sheet)
        .filter(({ tonight }) => tonight.state === 'played')
        .at(-1)?.set;

    if (!upFirst) {
        return { words: 'That’s everything on the sheet', isOn: false };
    }

    return { words: lastPlayed ? `Nothing on · ${lastPlayed.name} played` : `Nothing on yet · ${upFirst.name} up first`, isOn: false };
}

/**
 * The one status a set still to come shows in the running order (agreed 2026-12-24, mock-up
 * https://claude.ai/artifact/MpR35mgR13UsaePdRurY7m), the most pressing first: its owner isn't
 * there, people missing, open parts, otherwise "Ready" in green. Null when nothing's known.
 */
export function setStatus(set: SheetSet, timing: SetTiming): { words: string; isReady: boolean; isProblem?: boolean } | null {
    if (timing.owner !== 'here') {
        return readiness(set, timing);
    }

    if (timing.of > 0 && timing.here < timing.of) {
        return { words: `${timing.here} of ${timing.of} ${timing.counts}`, isReady: false };
    }

    if (timing.open_parts > 0) {
        return { words: `${timing.open_parts} open ${timing.open_parts === 1 ? 'part' : 'parts'}`, isReady: false };
    }

    return timing.of > 0 ? { words: 'Ready', isReady: true } : null;
}

/** "20 min late for its aim", "10 min early for its aim", "on time for its aim"; null without an aim. */
export function aimOffWords(timing: SetTiming): string | null {
    const off = timing.minutes_off_aim;

    if (timing.aimed_at === null || off === null) {
        return null;
    }

    return Math.abs(off) < 5 ? 'on time for its aim' : `${minutesInWords(Math.abs(off))} ${off > 0 ? 'late' : 'early'} for its aim`;
}

/**
 * A set's second line in the running order: who's arriving (or how many songs), how far off its
 * aim, and its lineup changes, e.g. "Kim arrives around 10pm · 2 lineup changes". The host and
 * admins see all of it; everyone else sees only how many songs.
 */
/** One fact on a set's row in the running order; songs and lineup changes carry an icon (agreed 2026-12-27). */
export type SetFact = { kind: 'songs' | 'arriving' | 'aim' | 'changes'; words: string };

export function setFacts(set: SheetSet, timing: SetTiming | undefined, showsWho: boolean, aimWords: string | null = null): SetFact[] {
    const songs = set.songs.filter(isStillToCome).length;
    const count: SetFact = { kind: 'songs', words: `${songs} ${songs === 1 ? 'song' : 'songs'}` };

    if (!showsWho || !timing) {
        return aimWords ? [count, { kind: 'aim', words: aimWords }] : [count];
    }

    const arriving = timing.waiting?.find((person) => person.arriving_at !== null);
    const aimOff = aimOffWords(timing);
    const facts: (SetFact | null)[] = [
        arriving?.arriving_at ? { kind: 'arriving', words: `${arriving.name.split(' ')[0]} arrives around ${startTime(arriving.arriving_at)}` } : count,
        aimOff ? { kind: 'aim', words: aimOff } : null,
        timing.lineup_changes > 0 ? { kind: 'changes', words: `${timing.lineup_changes} lineup ${timing.lineup_changes === 1 ? 'change' : 'changes'}` } : null,
    ];

    return facts.filter((fact): fact is SetFact => fact !== null);
}

/**
 * Everyone on a song still to come tonight who hasn't checked in, with what they're on: the top of
 * the run sheet's Who's here (agreed 2026-12-27), as that's what the host acts on.
 */
export function notInYetTonight(sheet: JamSheet): SetNeeds['notInYet'] {
    return acrossSetsToPlay(sheet, (set) => needsOf(set, true).notInYet);
}

/** Who said they aren't going, with their parts on sets still to play: the run sheet's People before check-in opens. */
export function notGoingToPlay(sheet: JamSheet): SetNeeds['notComing'] {
    return acrossSetsToPlay(sheet, (set) => needsOf(set, false).notComing);
}

/** The people a set lists, gathered across every set still to play, each once with all their parts. */
function acrossSetsToPlay(sheet: JamSheet, peopleOf: (set: SheetSet) => SetNeeds['notInYet']): SetNeeds['notInYet'] {
    const tonight = tonightBySet(sheet);
    const people = new Map<string, SetNeeds['notInYet'][number]>();

    for (const set of sheet.sets) {
        const state = tonight.get(set.id)?.state;

        if (state !== 'on_now' && state !== 'to_come') {
            continue;
        }

        for (const person of peopleOf(set)) {
            const entry = people.get(person.name) ?? { name: person.name, parts: [] };

            for (const { part, songs } of person.parts) {
                const onPart = entry.parts.find((each) => each.part === part);

                if (onPart) {
                    onPart.songs.push(...songs);
                } else {
                    entry.parts.push({ part, songs: [...songs] });
                }
            }

            people.set(person.name, entry);
        }
    }

    return [...people.values()];
}
