import { ChevronDownIcon } from '@heroicons/react/20/solid';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { clockTime } from '@/lib/dates';
import { useArrive } from '@/lib/motion';

export type SetSongRowProps = {
    title: string;
    artist?: string;
    /** The song's slots: one note per part. */
    children: ReactNode;
    /** A line under the slots, e.g. the choices a tapped note opened. */
    below?: ReactNode;
    /** The open song, between its note and its notes: Lyrics · Tab · Play, and tools on your own set. */
    drawer?: ReactNode;
    /** The title row (with its ⌄) opens and closes the song. The space around the notes does nothing. */
    onTitlePress?: () => void;
    /** The song is open. */
    isOpen?: boolean;
    /** When the song was played (ISO time), or null if it hasn't been ticked off. */
    playedAt?: string | null;
    /** The night moved past it without playing it. */
    isSkipped?: boolean;
    /** The song on now, while the jam is on. */
    isNow?: boolean;
    /**
     * The host's pen while the jam is on (agreed 2026-12-25): a tick circle takes the place of the ⌄,
     * so the row keeps its size. Tapping it ticks the song off, or takes the tick off.
     */
    onTick?: () => void;
    /** The row's element id, so the jam's "On now · War Pigs ›" can scroll to it. */
    anchorId?: string;
    /** "Also on Priya's set": another set at this jam has the same song. */
    alsoOn?: string | null;
    /** Under the name: the song's note ("In A minor"), or a line to write it on. */
    note?: ReactNode;
    /** The song's name is shown elsewhere (a Sets page card's song toggle), so only its notes and lines show. */
    isTitleHidden?: boolean;
    /** A note on this song is saving: taps on its notes wait until the sheet has the answer. */
    isSaving?: boolean;
};

const tick = (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4 shrink-0">
        <path d="M8 13.6 4.7 10.3l-1.1 1.1L8 15.8l9-9-1.1-1.1z" />
    </svg>
);

/** One song in a set with its slots underneath. */
export function SetSongRow({
    title,
    artist,
    children,
    below,
    drawer,
    onTitlePress,
    isOpen = false,
    playedAt = null,
    isSkipped = false,
    isNow = false,
    onTick,
    anchorId,
    alsoOn = null,
    note,
    isSaving = false,
    isTitleHidden = false,
}: SetSongRowProps) {
    const isPlayed = playedAt !== null;
    const name = (
        <>
            {isNow ? <span className="self-center rounded-[3px] bg-live px-2 text-tag tracking-wide text-live-ink">NOW</span> : null}
            <h3 className="font-semibold">{title}</h3>
            {artist ? <span className="text-body text-muted">{artist}</span> : null}
            {alsoOn ? <span className="rounded-[3px] border border-action-quiet px-2 text-tag text-action-ink">{alsoOn}</span> : null}
            {isPlayed ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-tag text-others-ink">
                    {tick}Played {clockTime(playedAt)}
                </span>
            ) : isSkipped ? (
                <span className="text-tag text-action-ink">Skipped</span>
            ) : null}
        </>
    );

    const arrive = useArrive();
    const tickCircle = onTick ? (
        <button
            type="button"
            aria-label={isPlayed ? `Untick ${title}` : `Tick off ${title}`}
            aria-pressed={isPlayed}
            onClick={onTick}
            className="-my-2 -mr-2.5 inline-grid size-11 flex-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ink"
        >
            <span
                className={cn(
                    'inline-grid size-[26px] place-items-center rounded-full border-2',
                    isPlayed ? 'border-others-ink bg-others-ink text-surface' : 'border-muted/60',
                )}
                aria-hidden="true"
            >
                {isPlayed ? tick : null}
            </span>
        </button>
    ) : null;

    return (
        <li
            id={anchorId}
            className={cn(
                arrive,
                'flex flex-col gap-2 border-b border-rule py-3 last:border-b-0',
                isNow && '-mx-4 border-l-[3px] border-l-live bg-live/6 pr-4 pl-[13px]',
            )}
            aria-current={isNow ? 'step' : undefined}
        >
            {isTitleHidden ? null : onTitlePress ? (
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={onTitlePress}
                        // A full-width, full-height tap target that doesn't push the notes down.
                        className="-mx-1 -my-2 flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-[2px] px-1 text-left focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">{name}</span>
                        {tickCircle ? null : (
                            <ChevronDownIcon
                                data-song-toggle=""
                                className={cn('size-5 flex-none text-muted transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')}
                                aria-hidden="true"
                            />
                        )}
                    </button>
                    {tickCircle}
                </div>
            ) : (
                <div className="flex flex-wrap items-baseline gap-x-2">{name}</div>
            )}
            {note}
            {drawer}
            {
                // Three notes to a row on a phone (long part names wrap); on wider screens they sit side by side.
                <div
                    className={cn('grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-start sm:gap-2 sm:*:min-w-28', isPlayed && 'opacity-75')}
                    aria-busy={isSaving || undefined}
                    onClickCapture={(event) => {
                        // While a note on this song saves, taps wait for the answer instead of racing it.
                        if (isSaving) {
                            event.preventDefault();
                            event.stopPropagation();
                        }
                    }}
                >
                    {children}
                </div>
            }
            {below}
        </li>
    );
}
