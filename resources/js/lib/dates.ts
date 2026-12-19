/**
 * A jam's date the way people say it: "Fri 9 Jan", with the year only when it isn't this year.
 * Takes the API's "YYYY-MM-DD" and reads it as a local date, never as UTC midnight.
 */
export function jamDate(isoDate: string, today: Date = new Date()): string {
    const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
    const date = new Date(year, month - 1, day);

    const parts = new Intl.DateTimeFormat('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        ...(year === today.getFullYear() ? {} : { year: 'numeric' }),
    }).formatToParts(date);

    return parts
        .filter((part) => part.type !== 'literal')
        .map((part) => part.value)
        .join(' ');
}

/** A start time the way a poster says it: "20:00" → "8pm", "19:30" → "7:30pm". */
export function startTime(time: string): string {
    const [hours = 0, minutes = 0] = time.split(':').map(Number);
    const suffix = hours < 12 ? 'am' : 'pm';
    const hour = hours % 12 === 0 ? 12 : hours % 12;

    return minutes === 0 ? `${hour}${suffix}` : `${hour}:${String(minutes).padStart(2, '0')}${suffix}`;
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

/** "21:40": the time something happened, on the viewer's clock, as a 24-hour time. */
export function clockTime(isoDateTime: string): string {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(isoDateTime));
}
