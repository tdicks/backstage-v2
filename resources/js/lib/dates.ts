/**
 * A jam's date the way people say it: "Fri 9 Jan", with the year only when it isn't this year.
 * Takes the API's "YYYY-MM-DD" and reads it as a local date, never as UTC midnight.
 */
export function jamDate(isoDate: string, today: Date = new Date(), isYearShown: boolean | 'auto' = 'auto'): string {
    const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
    const date = new Date(year, month - 1, day);

    const parts = new Intl.DateTimeFormat('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        ...(isYearShown === true || (isYearShown === 'auto' && year !== today.getFullYear()) ? { year: 'numeric' } : {}),
    }).formatToParts(date);

    return parts
        .filter((part) => part.type !== 'literal')
        .map((part) => part.value)
        .join(' ');
}

/** A month heading for jams and sets coming up: "December" this year, "January 2027" otherwise (agreed 2026-12-24). */
export function monthHeading(isoDate: string, today: Date = new Date()): string {
    const [year = 0, month = 1] = isoDate.split('-').map(Number);
    const name = new Intl.DateTimeFormat('en-GB', { month: 'long' }).format(new Date(year, month - 1, 1));

    return year === today.getFullYear() ? name : `${name} ${year}`;
}

/**
 * Things coming up in months, keeping their order: one group per month that has any, each with its
 * heading (see monthHeading). Used by Jams and Sets so the two always agree.
 */
export function byMonth<T>(items: readonly T[], dateOf: (item: T) => string, today: Date = new Date()): { month: string; heading: string; items: T[] }[] {
    const groups: { month: string; heading: string; items: T[] }[] = [];

    for (const item of items) {
        const date = dateOf(item);
        const month = date.slice(0, 7);
        const last = groups.at(-1);

        if (last?.month === month) {
            last.items.push(item);
        } else {
            groups.push({ month, heading: monthHeading(date, today), items: [item] });
        }
    }

    return groups;
}

/** A start time the way a poster says it: "20:00" → "8pm", "19:30" → "7:30pm". */
export function startTime(time: string): string {
    const [hours = 0, minutes = 0] = time.split(':').map(Number);
    const suffix = hours < 12 ? 'am' : 'pm';
    const hour = hours % 12 === 0 ? 12 : hours % 12;

    return minutes === 0 ? `${hour}${suffix}` : `${hour}:${String(minutes).padStart(2, '0')}${suffix}`;
}

/** "8pm–midnight", or just "8pm" when no end is set (agreed 2026-12-24: a jam has an end time). */
export function timeSpan(start: string, end: string | null): string {
    if (end === null) {
        return startTime(start);
    }

    const ends = end.startsWith('00:00') ? 'midnight' : startTime(end);

    return `${startTime(start)}–${ends}`;
}

/** The weekday of an API date, e.g. "2027-01-15" → "Friday". */
export function weekday(isoDate: string): string {
    const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);

    return new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(new Date(year, month - 1, day));
}

/** How long ago, briefly, for news: "now", "5m", "2h", "yesterday", "Mon", then "Fri 9 Jan". */
export function ago(isoDateTime: string, now: Date = new Date()): string {
    const then = new Date(isoDateTime);
    const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);

    if (minutes < 1) {
        return 'now';
    }

    if (minutes < 60) {
        return `${minutes}m`;
    }

    if (minutes < 24 * 60 && then.getDate() === now.getDate()) {
        return `${Math.floor(minutes / 60)}h`;
    }

    const days = Math.round(
        (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) /
            86_400_000,
    );

    if (days <= 1) {
        return 'yesterday';
    }

    if (days < 7) {
        return new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(then);
    }

    const local = `${then.getFullYear()}-${String(then.getMonth() + 1).padStart(2, '0')}-${String(then.getDate()).padStart(2, '0')}`;

    return jamDate(local, now);
}

/** When you last visited, briefly: "21:40" today, "Mon 21:40" this week, then "Fri 9 Jan" (agreed 2026-12-29). */
export function visitTime(isoDateTime: string, now: Date = new Date()): string {
    const then = new Date(isoDateTime);
    const days = Math.round(
        (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) /
            86_400_000,
    );

    if (days < 1) {
        return clockTime(isoDateTime);
    }

    if (days < 7) {
        return `${new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(then)} ${clockTime(isoDateTime)}`;
    }

    const local = `${then.getFullYear()}-${String(then.getMonth() + 1).padStart(2, '0')}-${String(then.getDate()).padStart(2, '0')}`;

    return jamDate(local, now);
}

/** "21:40": the time something happened, on the viewer's clock, as a 24-hour time. */
export function clockTime(isoDateTime: string): string {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(isoDateTime));
}

/**
 * "Tonight", or "Today" for a jam starting before 17:00 (agreed 2026-12-28, mock-up
 * https://claude.ai/artifact/FyPpFnj3j6HqF1TA3TA87j). The server picks the word (`day_word`, from
 * `Jam::dayWord()`); this only starts it with a capital.
 */
export function dayWordTitle(word: 'tonight' | 'today'): 'Tonight' | 'Today' {
    return word === 'today' ? 'Today' : 'Tonight';
}
