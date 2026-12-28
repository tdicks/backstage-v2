import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { useState } from 'react';
import { SongLinks } from '@/components/SongLinks';
import { useUndo } from '@/components/UndoToast';
import { clockTime } from '@/lib/dates';
import { cn } from '@/lib/cn';
import type { JamSheet, SheetSet, SheetSlot, SheetSong } from './queries';
import { RunSheetSong } from './RunSheetSong';
import { useSetWrite } from './setQueries';
import {
    isStillToCome,
    minutesInWords,
    needsOf,
    openByPart,
    openPartsCount,
    seesEstimates,
    timingsBySet,
    needsSummary,
    goingWord,
    type GoingWord,
    type SetNeeds,
} from './tonight';

/**
 * The run sheet (agreed 2026-12-25, mock-up https://claude.ai/artifact/UN6eR8PUXTDUfLpAcF71xA): the
 * host's place for running the night. The jam page stays the sign-up sheet; here the host ticks songs
 * off, keeps the running order and sees what each set needs. Who's on is plain words; for anyone
 * who can change a set, each song's ⌄ unfolds the sheet's own song with its parts (agreed 2026-12-27).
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

const capitalised = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** People missing from a set, each part on its own line: "lead vocals on Exo-Politics, Knights of Cydonia". */
export function PeopleMissing({ heading, people, className }: { heading: string; people: SetNeeds['notInYet']; className?: string }) {
    return (
        <div className={cn('border-t border-ink/20 pt-2 first:border-t-0 first:pt-0', className)}>
            <p className="mb-1 text-tag font-extrabold tracking-[0.1em] uppercase">{heading}</p>
            <ul aria-label={heading} className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1.5">
                {people.map(({ name, parts }) => (
                    <li key={name} className="col-span-2 grid grid-cols-subgrid">
                        <b className="font-bold">{name}</b>
                        <span className="text-detail leading-snug">
                            {parts.map(({ part, songs }) => (
                                <span key={part} className="block">
                                    {part} on {songs.join(', ')}
                                </span>
                            ))}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/**
 * What a set needs, laid out to read from the stage (agreed 2026-12-25, mock-up
 * https://claude.ai/artifact/T1pwMpPZexgYLnXNjDFQSH): the open parts by part, biggest gap first, then
 * who isn't coming (red, definite) and who hasn't checked in yet (grey: they may have forgotten).
 */
export function NeedsList({ needs, label, word = 'going' }: { needs: SetNeeds; label: string; word?: GoingWord }) {
    const isEmpty = needs.notComing.length + needs.notInYet.length + needs.open.length === 0;

    if (isEmpty) {
        return null;
    }

    const parts = openByPart(needs);

    return (
        <div role="group" aria-label={label} className="flex flex-col gap-2">
            {parts.length > 0 ? (
                <div>
                    {/* One heading per group (agreed 2026-12-27, mock-up https://claude.ai/artifact/DLzpjRNnBkX2LgpTP8CihZ). */}
                    <p className="mb-1 text-tag font-extrabold tracking-[0.1em] uppercase opacity-75">Open parts · {openPartsCount(needs)}</p>
                    <ul aria-label="Open parts" className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1.5">
                        {parts.map(({ part, songs, isEverySong }) => (
                            <li key={part} className="col-span-2 grid grid-cols-subgrid">
                                <b className="text-body font-extrabold text-action-ink">{capitalised(part)}</b>
                                <span className={cn('text-detail leading-snug', isEverySong && 'font-bold')}>
                                    <span className="sr-only">: </span>
                                    {isEverySong ? 'Every song' : songs.join(' · ')}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
            {needs.notComing.length > 0 ? <PeopleMissing heading={`Not ${word}`} people={needs.notComing} className="text-problem-ink" /> : null}
            {needs.notInYet.length > 0 ? <PeopleMissing heading="Not in yet" people={needs.notInYet} className="opacity-75" /> : null}
        </div>
    );
}

const tagTones = {
    problem: 'bg-problem-soft text-problem-ink',
    quiet: 'bg-ink/10 text-ink/80',
    open: 'bg-action-soft text-action-ink',
    ready: 'bg-others-soft text-others-ink',
} as const;

/** A folded set's summary for the host: "Jane not going", "Bob not in yet", "2 open parts" or, once it's on, "All here". */
export function NeedsTags({ needs, isLive, word }: { needs: SetNeeds; isLive: boolean; word?: GoingWord }) {
    const tags = needsSummary(needs, isLive, word);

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

/**
 * Who's on a song in plain words ("Dee drums · Sam Reid bass"), then the gaps as amber tags after
 * NEEDS (agreed 2026-12-25, mock-up https://claude.ai/artifact/T1pwMpPZexgYLnXNjDFQSH).
 */
export function WhoPlaysInWords({ song, isLive, word = isLive ? 'coming' : 'going' }: { song: SheetSong; isLive: boolean; word?: GoingWord }) {
    const who = (slot: SheetSlot & { person: NonNullable<SheetSlot['person']> }) => {
        const part = slot.part.name.toLowerCase();
        const name = slot.person.kind === 'you' ? 'You' : slot.person.name;

        if (slot.person.attendance === 'not_coming') {
            return (
                <span className="text-problem-ink">
                    {part}: {name} not {word}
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
    const filled = song.slots.filter((slot): slot is SheetSlot & { person: NonNullable<SheetSlot['person']> } => slot.person !== null);
    const open = song.slots.filter((slot) => slot.person === null);

    return (
        <>
            {filled.length > 0 ? (
                <p className="mt-0.5 text-detail leading-snug">
                    {filled.map((slot, index) => (
                        <span key={slot.id}>
                            {index > 0 ? <span className="opacity-60"> · </span> : null}
                            {who(slot)}
                        </span>
                    ))}
                </p>
            ) : null}
            {open.length > 0 ? (
                <p className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="mr-0.5 text-tag font-extrabold tracking-[0.08em] text-action-ink uppercase">Needs</span>
                    {open.map((slot) => (
                        <span key={slot.id} className="rounded-[3px] bg-action-soft px-1.5 text-tag font-semibold text-action-ink">
                            {slot.part.name.toLowerCase()}
                        </span>
                    ))}
                </p>
            ) : null}
        </>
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
export function ToCallOut({ setName, needs, className, word }: { setName: string; needs: SetNeeds; className?: string; word?: GoingWord }) {
    if (needs.notComing.length + needs.notInYet.length + needs.open.length === 0) {
        return null;
    }

    return (
        <div className={cn('rounded-[3px] bg-page px-3 py-2', className)}>
            <NeedsList needs={needs} label={`What ${setName} needs`} word={word} />
        </div>
    );
}

export function OnNowSet({
    sheet,
    set,
    song: songOnNow,
    tools,
    children,
}: {
    sheet: JamSheet;
    set: SheetSet;
    /** The song on now: none once every song is ticked (the set stays on stage until it's finished). */
    song: SheetSong | null;
    /** The set's tools as plain words: Finished, Off stage, Not tonight, Sheet ›. */
    tools: React.ReactNode[];
    /** At the bottom of the card: the big "✓ War Pigs played". */
    children?: React.ReactNode;
}) {
    const tickOff = useTickOff(sheet.id);
    const [isUnfolded, setIsUnfolded] = useState(false);
    const canTick = set.abilities.tick_off;
    const nowIndex = songOnNow ? set.songs.findIndex((song) => song.id === songOnNow.id) : -1;
    const needs = needsOf(set, true, nowIndex < 0 ? [] : set.songs.slice(nowIndex).filter(isStillToCome));
    const played = set.songs.filter((song) => song.played_at !== null).length;
    const timing = seesEstimates(sheet) ? timingsBySet(sheet).get(set.id) : undefined;

    return (
        // A paper card with navy only as a band on top: that's what's live (agreed 2026-12-26, option A).
        <section aria-label={`On stage: ${set.name}`} className="paper overflow-hidden rounded-[4px] px-3 pb-3">
            <button
                type="button"
                aria-expanded={isUnfolded}
                onClick={() => setIsUnfolded(!isUnfolded)}
                data-theme="night"
                className="-mx-3 flex min-h-12 w-[calc(100%+1.5rem)] items-center gap-2.5 bg-live px-3 py-1.5 text-left text-live-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-live-ink"
            >
                <span className="size-2.5 flex-none rounded-full bg-on-air ring-3 ring-on-air/25" aria-hidden="true" />
                <span className="min-w-0 flex-1 leading-snug">
                    <b className="font-display text-heading">{set.name}</b>{' '}
                    <span className="text-detail opacity-80">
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
                <div role="group" aria-label={`${set.name}: tools`} className="flex flex-wrap gap-x-3 border-b border-rule py-1">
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
                                'flex items-start gap-2.5 border-t border-rule py-2 first:border-t-0',
                                isNow && '-mx-3 bg-page px-3 shadow-[inset_3px_0_0_var(--color-on-air)]',
                            )}
                        >
                            {canTick ? (
                                <button
                                    type="button"
                                    aria-label={isPlayed ? `Untick ${song.title}` : `Tick off ${song.title}`}
                                    aria-pressed={isPlayed}
                                    onClick={() => tickOff(song)}
                                    className="-my-2 -ml-2 inline-grid size-11 flex-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ink"
                                >
                                    <span
                                        className={cn(
                                            'inline-grid size-[26px] place-items-center rounded-full border-2',
                                            isPlayed ? 'border-others bg-others text-white' : 'border-ink/40',
                                        )}
                                        aria-hidden="true"
                                    >
                                        {isPlayed ? tick : null}
                                    </span>
                                </button>
                            ) : (
                                <span className="inline-grid w-5 flex-none place-items-center pt-0.5 text-others" aria-hidden="true">
                                    {isPlayed ? tick : null}
                                </span>
                            )}
                            <div className="min-w-0 flex-1">
                                {/* Its parts unfold here too, as on the sheet (agreed 2026-12-27). */}
                                <RunSheetSong
                                    sheet={sheet}
                                    set={set}
                                    song={song}
                                    isFaded={isPlayed}
                                    extras={
                                        <>
                                            {isPlayed ? (
                                                <span className="ml-2 text-detail opacity-80">{song.played_at ? clockTime(song.played_at) : null}</span>
                                            ) : null}
                                            {isNow ? (
                                                <span className="ml-2 rounded-[3px] bg-on-air px-1.5 align-[2px] text-tag font-extrabold tracking-wide text-white">
                                                    NOW
                                                </span>
                                            ) : null}
                                        </>
                                    }
                                    summary={
                                        <>
                                            {isPlayed ? null : <WhoPlaysInWords song={song} isLive word={goingWord(sheet)} />}
                                            {isNow ? (
                                                <div className="mt-1.5">
                                                    <SongLinks song={song} />
                                                </div>
                                            ) : null}
                                        </>
                                    }
                                />
                            </div>
                        </li>
                    );
                })}
            </ol>
            <ToCallOut setName={set.name} needs={needs} className="mt-1 mb-1" word={goingWord(sheet)} />
            {children}
        </section>
    );
}
