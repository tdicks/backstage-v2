import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type SetSongRowProps = {
    title: string;
    artist?: string;
    /** The song's slots: one note per part, or one note for all of a person's parts. */
    children: ReactNode;
    /** A line under the slots, e.g. the choices a tapped note opened. */
    below?: ReactNode;
    /** Tapping the song's name opens its line (lyrics, tab, and tools on your own set). */
    onTitlePress?: () => void;
    /** The song's own line is showing. */
    isOpen?: boolean;
};

/** One song in a set with its slots underneath. */
export function SetSongRow({ title, artist, children, below, onTitlePress, isOpen = false }: SetSongRowProps) {
    const name = (
        <>
            <h3 className="font-semibold">{title}</h3>
            {artist ? <span className="truncate text-sm text-muted">{artist}</span> : null}
        </>
    );

    return (
        <li className="flex flex-col gap-2 border-b border-rule py-3 last:border-b-0">
            {onTitlePress ? (
                <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={onTitlePress}
                    className={cn(
                        '-mx-1 flex min-h-11 items-baseline gap-2 self-start rounded-[2px] px-1 text-left focus-visible:outline-2 focus-visible:outline-ink',
                        isOpen && 'outline-2 outline-offset-2 outline-you-ink',
                    )}
                >
                    {name}
                </button>
            ) : (
                <div className="flex items-baseline gap-2">{name}</div>
            )}
            <div className="flex flex-wrap items-start gap-2">{children}</div>
            {below}
        </li>
    );
}
