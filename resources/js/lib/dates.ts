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
