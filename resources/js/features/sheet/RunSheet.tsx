import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { useState } from 'react';
import { SongLinks } from '@/components/SongLinks';
import { useUndo } from '@/components/UndoToast';
import { clockTime } from '@/lib/dates';
import { cn } from '@/lib/cn';
import type { JamSheet, SheetSet, SheetSlot, SheetSong } from './queries';
import { useSetWrite } from './setQueries';
import { isStillToCome, minutesInWords, needsOf, seesEstimates, timingsBySet, needsSummary, type PartOnSongs, type SetNeeds } from './tonight';

/**
 * The run sheet (agreed 2026-12-25, mock-up https://claude.ai/artifact/UN6eR8PUXTDUfLpAcF71xA): the
 * host's place for running the night. The jam page stays the sign-up sheet; here the host ticks songs
 * off, keeps the running order and sees what each set needs. Who's on is plain words, not part
 * notes, so nothing here looks like it changes who plays: that's done on the sheet.
 */

const tick = (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-4">
        <path d="M8 13.6 4.7 10.3l-1.1 1.1L8 15.8l9-9-1.1-1.1z" />
    </svg>
);

/** Ticks a song off (or takes the tick off) with Undo: the host's pen. */
export function useTickOff(jamId: number) {
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(jamId, tell);
    const write = (setSongId: number, played: boolean) => setWrite.mutateAsync({ kind: 'tick-off', setSongId, played }).catch(() => null);

    return (song: SheetSong) => {
        const played = song.played_at === null;
        void write(song.id, played);
        offerUndo({
            message: played ? `${song.title} ticked off as played` : `${song.title} unticked`,
            onUndo: () => void write(song.id, !played),
        });
    };
}

function Bold({ children }: { children: string }) {
    return <b className="font-semibold text-live-ink">{children}</b>;
}

/** "bass on Keelhauled, Hangover and Drink, lead guitar on Paranoid", with the parts and songs in bold. */
function PartsOnSongs({ parts }: { parts: PartOnSongs[] }) {
    return (
        <>
            {parts.map(({ part, songs }, index) => (
                <span key={part}>
                    {index > 0 ? ', ' : null}
                    <Bold>{part}</Bold> on{' '}
                    {songs.map((song, songIndex) => (
                        <span key={song}>
                            {songIndex === 0 ? null : songIndex === songs.length - 1 ? ' and ' : ', '}
                            <Bold>{song}</Bold>
                        </span>
                    ))}
                </span>
            ))}
        </>
    );
}

/**
 * What a set needs, by person and by song: who isn't coming (red, definite), who hasn't checked in yet
 * (grey, softer: they may have forgotten), then the open parts.
 */
export function NeedsList({ needs, label }: { needs: SetNeeds; label: string }) {
    const isEmpty = needs.notComing.length + needs.notInYet.length + needs.open.length === 0;

    if (isEmpty) {
        return null;
    }

    return (
        <ul aria-label={label} className="flex flex-col gap-1 text-detail leading-snug">
            {needs.notComing.map(({ name, parts }) => (
                <li key={`not-coming-${name}`} className="text-problem-ink">
                    <Bold>{name}</Bold> {name === 'You' ? "aren't" : "isn't"} coming: <PartsOnSongs parts={parts} />
                </li>
            ))}
            {needs.notInYet.map(({ name, parts }) => (
                <li key={`not-in-${name}`} className="opacity-80">
                    <Bold>{name}</Bold> {name === 'You' ? "haven't" : "hasn't"} checked in yet: <PartsOnSongs parts={parts} />
                </li>
            ))}
            {needs.open.map(({ song, parts }) => (
                <li key={`open-${song}`} className="text-action-ink">
                    Needs{' '}
                    {parts.map((part, index) => (
                        <span key={`${part}-${index}`}>
                            {index === 0 ? null : index === parts.length - 1 ? ' and ' : ', '}
                            <Bold>{part}</Bold>
                        </span>
                    ))}{' '}
                    on <Bold>{song}</Bold>
                </li>
            ))}
        </ul>
    );
}

const tagTones = {
    problem: 'bg-problem-soft text-problem-ink',
    quiet: 'bg-live-ink/10 text-live-ink/80',
    open: 'bg-action-soft text-action-ink',
    ready: 'bg-others-soft text-others-ink',
} as const;

/** A folded set's summary for the host: "Jane not coming", "Bob not in yet", "2 needed" or, once it's on, "All here". */
export function NeedsTags({ needs, isLive }: { needs: SetNeeds; isLive: boolean }) {
    const tags = needsSummary(needs, isLive);

    return tags.length === 0 ? null : (
        <span className="mt-1 flex flex-wrap gap-1">
            {tags.map((tag) => (
                <span key={tag.words} className={cn('rounded-[3px] px-1.5 text-tag font-bold', tagTones[tag.tone])}>
                    {tag.words}
                </span>
            ))}
        </span>
    );
}

/** "Dee drums · Sam Reid bass · vocals needed", in plain words. */
export function WhoPlaysInWords({ song, isLive }: { song: SheetSong; isLive: boolean }) {
    const who = (slot: SheetSlot) => {
        const part = slot.part.name.toLowerCase();

        if (slot.person === null) {
            return <span className="text-action-ink">{part} needed</span>;
        }

        const name = slot.person.kind === 'you' ? 'You' : slot.person.name;

        if (slot.person.attendance === 'not_coming') {
            return (
                <span className="text-problem-ink">
                    {part}: {name} not coming
                </span>
            );
        }

        const isAway = isLive && !slot.person.is_here && slot.person.kind !== 'guest' && slot.person.kind !== 'former';

        return (
            <span className={isAway ? 'opacity-70' : undefined}>
                <b className="font-semibold">{name}</b> {part}
                {isAway ? ' (not in yet)' : ''}
            </span>
        );
    };

    return song.slots.length === 0 ? null : (
        <p className="mt-0.5 text-detail leading-snug">
            {song.slots.map((slot, index) => (
                <span key={slot.id}>
                    {index > 0 ? <span className="opacity-60"> · </span> : null}
                    {who(slot)}
                </span>
            ))}
        </p>
    );
}

/**
 * The set on now, opened up: each song with a tick circle for whoever can tick it off, who's on it in
 * plain words, and what to call out. Its ⌄ unfolds its tools, like any other set.
 */
/**
 * What the host shouts out on the mic for a set (agreed 2026-12-25): the same box on the set on stage
 * and on a set still to come when it's unfolded, so it reads the same between sets.
 */
export function ToCallOut({ setName, needs, className }: { setName: string; needs: SetNeeds; className?: string }) {
    if (needs.notComing.length + needs.notInYet.length + needs.open.length === 0) {
        return null;
    }

    return (
        <div className={cn('rounded-[3px] bg-live-ink/8 px-3 py-2', className)}>
            <p className="mb-1 text-tag font-extrabold tracking-[0.1em] uppercase opacity-75">To call out · {setName}</p>
            <NeedsList needs={needs} label={`To call out for ${setName}`} />
        </div>
    );
}

export function OnNowSet({
    sheet,
    set,
    song: songOnNow,
    tools,
}: {
    sheet: JamSheet;
    set: SheetSet;
    /** The song on now: none once every song is ticked (the set stays on stage until it's finished). */
    song: SheetSong | null;
    /** The set's tools as plain words: Finished, Off stage, Not tonight, Sheet ›. */
    tools: React.ReactNode[];
}) {
    const tickOff = useTickOff(sheet.id);
    const [isUnfolded, setIsUnfolded] = useState(false);
    const canTick = set.abilities.tick_off;
    const nowIndex = songOnNow ? set.songs.findIndex((song) => song.id === songOnNow.id) : -1;
    const needs = needsOf(set, true, nowIndex < 0 ? [] : set.songs.slice(nowIndex).filter(isStillToCome));
    const played = set.songs.filter((song) => song.played_at !== null).length;
    const timing = seesEstimates(sheet) ? timingsBySet(sheet).get(set.id) : undefined;

    return (
        <section aria-label={`On stage: ${set.name}`} className="rounded-[4px] bg-live-ink/8 px-3 pt-2 pb-1 shadow-[inset_3px_0_0_var(--color-on-air)]">
            <button
                type="button"
                aria-expanded={isUnfolded}
                onClick={() => setIsUnfolded(!isUnfolded)}
                className="flex min-h-11 w-full items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-live-ink"
            >
                <span className="min-w-0 flex-1">
                    <b className="text-heading">{set.name}</b>{' '}
                    <span className="text-detail opacity-75">
                        {set.owner.kind === 'you' ? 'You' : set.owner.name}
                        {played === set.songs.length ? ` · all ${played} ticked` : played > 0 ? ` · ${played} of ${set.songs.length} ticked` : ''}
                        {timing && timing.minutes > 0 ? ` · about ${minutesInWords(timing.minutes)} left` : ''}
                    </span>
                </span>
                <ChevronDownIcon
                    className={cn('size-5 flex-none opacity-75 transition-transform motion-reduce:transition-none', isUnfolded && 'rotate-180')}
                    aria-hidden="true"
                />
            </button>
            {isUnfolded && tools.length > 0 ? (
                <div role="group" aria-label={`${set.name}: tools`} className="flex flex-wrap gap-x-3 border-t border-live-ink/20 py-1">
                    {tools}
                </div>
            ) : null}
            <ol aria-label={`Songs in ${set.name}`}>
                {set.songs.map((song) => {
                    const isNow = song.id === songOnNow?.id;
                    const isPlayed = song.played_at !== null;

                    return (
                        <li
                            key={song.id}
                            aria-current={isNow ? 'step' : undefined}
                            className={cn(
                                'flex items-start gap-2.5 border-t border-live-ink/15 py-2',
                                isNow && '-mx-3 bg-live-ink/8 px-3 shadow-[inset_3px_0_0_var(--color-on-air)]',
                            )}
                        >
                            {canTick ? (
                                <button
                                    type="button"
                                    aria-label={isPlayed ? `Untick ${song.title}` : `Tick off ${song.title}`}
                                    aria-pressed={isPlayed}
                                    onClick={() => tickOff(song)}
                                    className="-my-2 -ml-2 inline-grid size-11 flex-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-live-ink"
                                >
                                    <span
                                        className={cn(
                                            'inline-grid size-[26px] place-items-center rounded-full border-2',
                                            isPlayed ? 'border-others-ink bg-others-ink text-live' : 'border-live-ink/45',
                                        )}
                                        aria-hidden="true"
                                    >
                                        {isPlayed ? tick : null}
                                    </span>
                                </button>
                            ) : (
                                <span className="inline-grid w-5 flex-none place-items-center pt-0.5 text-others-ink" aria-hidden="true">
                                    {isPlayed ? tick : null}
                                </span>
                            )}
                            <div className="min-w-0 flex-1">
                                <p className={cn('text-body', isPlayed && 'opacity-70')}>
                                    <b className="font-semibold">{song.title}</b>
                                    {isPlayed ? <span className="ml-2 text-detail opacity-80">{song.played_at ? clockTime(song.played_at) : null}</span> : null}
                                    {isNow ? (
                                        <span className="ml-2 rounded-[3px] bg-on-air px-1.5 align-[2px] text-tag font-extrabold tracking-wide text-white">
                                            NOW
                                        </span>
                                    ) : null}
                                </p>
                                {isPlayed ? null : <WhoPlaysInWords song={song} isLive />}
                                {isNow ? (
                                    <div className="mt-1.5">
                                        <SongLinks song={song} tone="live" />
                                    </div>
                                ) : null}
                            </div>
                        </li>
                    );
                })}
            </ol>
            <ToCallOut setName={set.name} needs={needs} className="mb-2" />
        </section>
    );
}
