import { TheirWords, useSharedText } from './liveSheet';

const label = 'text-[11px] font-semibold tracking-wide text-muted uppercase';

/** "Note In A minor, slow and sparse" under a song's name. */
export function SongNote({ note }: { note: string }) {
    return (
        <p className="-mt-1 flex items-baseline gap-1.5 text-sm">
            <span className={label}>Note</span>
            <span>{note}</span>
        </p>
    );
}

/** A line to write the song's note on, for the people running the set. Saved when they leave it; emptied, it goes. */
export function SongNoteLine({ songTitle, note, onSave }: { songTitle: string; note: string | null; onSave: (note: string | null) => void }) {
    const shared = useSharedText(note ?? '', (text) => {
        const trimmed = text.trim();
        const next = trimmed === '' ? null : trimmed;

        if (next !== note) {
            onSave(next);
        }
    });

    const line = (
        <label className="-mt-1 flex items-baseline gap-1.5 text-sm">
            <span className={label}>Note</span>
            <input
                aria-label={`Note on ${songTitle}`}
                value={shared.text}
                maxLength={120}
                placeholder="Key, capo, intro…"
                onChange={(event) => shared.setText(event.target.value)}
                onFocus={shared.onFocus}
                onBlur={shared.onBlur}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.currentTarget.blur();
                    }
                }}
                className="min-w-0 flex-1 border-0 border-b-[1.5px] border-dashed border-muted/45 bg-transparent p-0 text-base text-ink placeholder:text-muted/70 focus-visible:border-you-ink focus-visible:outline-none"
            />
        </label>
    );

    // Same shape either way, so the box keeps its focus and what's typed while the choice shows.
    return (
        <>
            {line}
            {shared.theirs ? <TheirWords theirs={shared.theirs} onKeep={shared.keepYours} onUse={shared.takeTheirs} /> : null}
        </>
    );
}
