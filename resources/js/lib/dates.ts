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
