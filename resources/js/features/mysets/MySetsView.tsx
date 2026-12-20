import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { messageOf } from '@/features/sheet/queries';
import { ordinal } from '@/features/sheet/tonight';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { listInWords } from '@/lib/words';
import { mySetsOptions, type MySet } from './queries';

const chip = 'rounded-full px-2 py-px text-xs font-semibold whitespace-nowrap';

/** "tonight · 3rd up", "on now", "played", or the jam's date. */
function whenSay(set: MySet): string {
    if (set.when !== 'tonight') {
        return jamDate(set.jam.starts_on);
    }

    switch (set.place?.state) {
        case 'on_now':
            return 'on now';
        case 'played':
            return 'tonight · played';
        case 'skipped':
            return 'skipped tonight';
        default:
            return set.place?.place ? `tonight · ${ordinal(set.place.place)} up` : 'tonight';
    }
}

/** What a set you run still needs on a song: "drums free", "3 parts free" or "full". */
function freeSay(parts: string[], hasParts: boolean): string {
    if (!hasParts) {
        return 'no parts yet';
    }

    if (parts.length === 0) {
        return 'full';
    }

    return parts.length <= 2 ? `${listInWords(parts.map((part) => part.toLowerCase()))} free` : `${parts.length} parts free`;
}

/**
 * My sets (agreed 2026-12-20, mock-up https://claude.ai/artifact/WLf6bbf2xn4JkXeZrCSueA): every set
 * you run, help with or play in, tonight first, then coming up, then past. Each card opens the set
 * on its jam's sheet, where the editing happens.
 */
export function MySetsView() {
    const { data, isPending, error } = useQuery(mySetsOptions());
    const [isShowingAllPast, setIsShowingAllPast] = useState(false);

    if (isPending) {
        return <p className="text-desk-muted">Opening your sets…</p>;
    }

    if (data === undefined) {
        return <p className="text-desk-muted">{messageOf(error, "Couldn't open your sets.")}</p>;
    }

    const tonight = data.sets.filter((set) => set.when === 'tonight');
    const comingUp = data.sets.filter((set) => set.when === 'coming_up');
    const past = data.sets.filter((set) => set.when === 'past');
    // Yours first, then sets you only play in, keeping each group's order.
    const yoursFirst = (sets: MySet[]) => [...sets.filter((set) => set.role !== 'plays'), ...sets.filter((set) => set.role === 'plays')];

    return (
        <section className="flex flex-col gap-2">
            <h1 className="font-display text-3xl font-bold text-desk-ink">My sets</h1>
            {data.sets.length === 0 ? (
                <div className="paper rounded-[4px] px-4 py-3">
                    <p className="font-semibold">No sets yet</p>
                    <p className="mt-1 text-sm text-muted">
                        Sets you run, help with or play in show here. Start one on a jam's sheet, or find songs the room can play in the songbook.
                    </p>
                    <Link
                        to="/jams"
                        className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        Go to jams →
                    </Link>
                </div>
            ) : null}
            {tonight.length > 0 ? <Group title={`Tonight · ${tonight[0]?.jam.name ?? ''}`} sets={yoursFirst(tonight)} /> : null}
            {comingUp.length > 0 ? <Group title="Coming up" sets={comingUp} /> : null}
            {past.length > 0 ? (
                <div className="paper mt-3 rounded-[4px] px-4 py-3">
                    <h2 className="font-semibold">
                        Past sets <span className="font-normal text-muted">· {data.pastCount}</span>
                    </h2>
                    <ul aria-label="Past sets" className="mt-1">
                        {(isShowingAllPast ? past : past.slice(0, 3)).map((set) => (
                            <li key={set.id} className="border-t border-rule first:border-t-0">
                                <Link
                                    to="/jams/$jamId"
                                    params={{ jamId: set.jam.id }}
                                    hash={`set-${set.id}`}
                                    className="flex min-h-11 items-center justify-between gap-3 text-sm focus-visible:outline-2 focus-visible:outline-ink"
                                >
                                    <span className="min-w-0 font-semibold">{set.name}</span>
                                    <span className="flex-none text-[13px] text-muted">
                                        {jamDate(set.jam.starts_on)} · {set.played_count} of {set.song_count} played
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                    {past.length > 3 && !isShowingAllPast ? (
                        <button
                            type="button"
                            onClick={() => setIsShowingAllPast(true)}
                            className="min-h-11 text-sm font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-ink"
                        >
                            Show all
                        </button>
                    ) : null}
                </div>
            ) : null}
        </section>
    );
}

function Group({ title, sets }: { title: string; sets: MySet[] }) {
    return (
        <>
            <h2 className="mt-3 text-[13px] font-semibold text-desk-ink/85">{title}</h2>
            <ul aria-label={title} className="flex flex-col gap-2.5">
                {sets.map((set) => (
                    <li key={set.id}>
                        <SetCard set={set} />
                    </li>
                ))}
            </ul>
        </>
    );
}

function SetCard({ set }: { set: MySet }) {
    const isYours = set.role !== 'plays';
    const yourSongs = set.songs.filter((song) => song.your_parts.length > 0);
    const songs = isYours ? set.songs : yourSongs;

    return (
        <Link
            to="/jams/$jamId"
            params={{ jamId: set.jam.id }}
            hash={`set-${set.id}`}
            aria-label={`${set.name}, ${set.jam.name}`}
            className="paper block rounded-[4px] px-4 py-3 text-ink shadow-(--note-shadow) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
        >
            <span className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                    <span className="block font-display text-lg leading-tight font-bold">{set.name}</span>
                    <span className="block text-[13px] text-muted">
                        {set.jam.name} · {whenSay(set)}
                        {set.run_by ? ` · run by ${set.run_by}` : ''}
                    </span>
                </span>
                <span className="flex max-w-[50%] flex-wrap justify-end gap-1">
                    <span className={cn(chip, 'bg-you-soft text-you-ink')}>
                        {set.role === 'runs'
                            ? 'You run it'
                            : set.role === 'helps'
                              ? 'You help'
                              : `You're on ${yourSongs.length} ${yourSongs.length === 1 ? 'song' : 'songs'}`}
                    </span>
                    {isYours
                        ? set.helpers.map((helper) => (
                              <span key={helper} className={cn(chip, 'bg-others-soft text-others-ink')}>
                                  {helper} helps
                              </span>
                          ))
                        : null}
                </span>
            </span>
            {songs.length > 0 ? (
                <span className="mt-2 block border-t border-rule">
                    {songs.map((song) => (
                        <span key={song.id} className="flex justify-between gap-3 border-b border-rule py-1.5 text-sm last:border-b-0">
                            <span className="min-w-0 font-semibold">{song.title}</span>
                            {isYours ? (
                                <span
                                    className={cn(
                                        'max-w-[55%] flex-none text-right text-[13px]',
                                        song.free_parts.length > 0 ? 'font-semibold text-action-ink' : 'text-muted',
                                    )}
                                >
                                    {freeSay(song.free_parts, song.part_count > 0)}
                                </span>
                            ) : (
                                <span className="max-w-[55%] flex-none text-right text-[13px] font-semibold text-you-ink">
                                    {listInWords(song.your_parts.map((part) => part.toLowerCase()))}
                                </span>
                            )}
                        </span>
                    ))}
                </span>
            ) : (
                <span className="mt-2 block text-sm text-muted">No songs yet</span>
            )}
            <span className="mt-2 block text-sm font-semibold text-action-ink">Open on the sheet →</span>
        </Link>
    );
}
