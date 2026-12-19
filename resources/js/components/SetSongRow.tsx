import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { clockTime } from '@/lib/dates';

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
    /** When the song was played (ISO time), or null if it hasn't been ticked off. */
    playedAt?: string | null;
    /** Ticks the song off as played, or unticks it. Only for the people running the set and admins. */
    onTickOff?: () => void;
};

const tick = (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4 shrink-0">
        <path d="M8 13.6 4.7 10.3l-1.1 1.1L8 15.8l9-9-1.1-1.1z" />
    </svg>
);

/** One song in a set with its slots underneath. */
export function SetSongRow({ title, artist, children, below, onTitlePress, isOpen = false, playedAt = null, onTickOff }: SetSongRowProps) {
    const isPlayed = playedAt !== null;
    const name = (
        <>
            <h3 className="font-semibold">{title}</h3>
            {artist ? <span className="truncate text-sm text-muted">{artist}</span> : null}
            {isPlayed ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-others-ink">
                    {tick}Played {clockTime(playedAt)}
                </span>
            ) : null}
        </>
    );

    return (
        <li className="relative flex flex-col gap-2 border-b border-rule py-3 last:border-b-0">
            {onTickOff ? (
                <button
                    type="button"
                    aria-pressed={isPlayed}
                    aria-label={isPlayed ? `${title}: played. Untick` : `Tick off ${title} as played`}
                    onClick={onTickOff}
                    className={cn(
                        'absolute top-3 right-0 grid size-11 place-items-center rounded-full text-[10px] leading-tight font-semibold focus-visible:outline-2 focus-visible:outline-ink',
                        isPlayed
                            ? 'border-[1.5px] border-others bg-others-soft text-others-ink'
                            : 'border-[1.5px] border-dashed border-action-quiet text-action-ink',
                    )}
                >
                    {isPlayed ? tick : 'Played?'}
                </button>
            ) : null}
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
            <div className={cn('flex flex-wrap items-start gap-2', onTickOff && 'pr-13', isPlayed && 'opacity-75')}>{children}</div>
            {below}
        </li>
    );
}
