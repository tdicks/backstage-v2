/** Joins items the way a person would say them: "bass", "bass and keys", "vocals, bass and keys". */
export function listInWords(items: readonly string[]): string {
    if (items.length <= 1) {
        return items[0] ?? '';
    }

    return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
