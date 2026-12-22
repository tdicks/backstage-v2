import { CheckIcon } from '@heroicons/react/20/solid';
import { Placeholder } from '@/components/Placeholder';
import { cameFrom } from '@/components/BackLink';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { messageOf } from '@/features/sheet/queries';
import { field, Line, LineButton, LineLink, lineButton, minutes } from '@/features/sheet/SetLines';
import { partsOptions } from '@/features/sheet/setQueries';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { addToSet, rubOutSet, rubOutSetSong, songbookPageKeys, songPageOptions, startSetWith, useSongWrite, type SongPage, type SongWrite } from './queries';
import { StandardBadge } from './SongbookView';

const chip =
    'inline-flex min-h-10 items-center gap-1 rounded-[3px] border-[1.5px] px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

type Part = { id: number; name: string };

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="border-t border-rule pt-3" aria-label={title}>
            <h2 className="mb-2 text-[13px] font-semibold text-muted">{title}</h2>
            {children}
        </section>
    );
}

/** "September 2025". */
function monthYear(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(iso));
}

/**
 * A song's page in the songbook: Lyrics and Tab, adding it to one of your sets, what you can play on
 * it, its usual parts, who can play it and when it was played. Whoever added it and admins fix the
 * title and artist in place; admins choose the standards, everyone else suggests them. Every change
 * has Undo.
 */
export function SongPageView({ songId }: { songId: number }) {
    const { data: song, isPending, error } = useQuery(songPageOptions(songId));
    const write = useSongWrite(songId);
    const { offerUndo, tell } = useUndo();
    const [line, setLine] = useState<'add-to-set' | null>(null);

    if (isPending) {
        return <Placeholder label="Opening the song" rows={1} shape="card" />;
    }

    if (song === undefined) {
        return <p className="text-desk-muted">{messageOf(error, "Couldn't open that song.")}</p>;
    }

    const change = (next: SongWrite, message: string, undo: SongWrite) =>
        write.mutate(next, {
            onSuccess: () =>
                offerUndo({ message, onUndo: () => write.mutate(undo, { onError: (problem) => tell(messageOf(problem, "Couldn't undo that.")) }) }),
            onError: (problem) => tell(messageOf(problem, "Couldn't save that.")),
        });

    return (
        <article className="paper flex flex-col gap-4 rounded-[4px] p-4 sm:p-5">
            <header>
                <EditableText
                    label="Song"
                    value={song.title}
                    canEdit={song.abilities.edit}
                    className="font-display text-2xl leading-tight font-bold"
                    onSave={(title) => change({ kind: 'update', title }, `Changed to “${title}”`, { kind: 'update', title: song.title })}
                    as="h1"
                />
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
                    <EditableText
                        label="Artist"
                        value={song.artist}
                        canEdit={song.abilities.edit}
                        onSave={(artist) => change({ kind: 'update', artist }, `Changed to ${artist}`, { kind: 'update', artist: song.artist })}
                    />
                    {song.duration_seconds ? <span>· {minutes(song.duration_seconds)}</span> : null}
                    {song.is_standard ? <StandardBadge /> : null}
                    {song.added_by ? <span>· added by {song.added_by.kind === 'you' ? 'you' : song.added_by.name}</span> : null}
                </p>
            </header>

            <div className="flex flex-wrap gap-2">
                <LineLink href={song.lyrics_url}>Lyrics</LineLink>
                <LineLink href={song.tab_url}>Tab</LineLink>
                {song.your_sets.length > 0 || song.new_set_jam !== null ? (
                    <button
                        type="button"
                        aria-expanded={line === 'add-to-set'}
                        onClick={() => setLine(line === 'add-to-set' ? null : 'add-to-set')}
                        className={cn(lineButton, 'border-dashed border-action-quiet text-action-ink')}
                    >
                        + Add to one of your sets
                    </button>
                ) : null}
                <StandardControl song={song} change={change} />
            </div>

            {line === 'add-to-set' ? <AddToSetLine song={song} onClose={() => setLine(null)} /> : null}
            {song.suggestion && !song.is_standard ? <SuggestedNote suggestion={song.suggestion} /> : null}

            <YourParts song={song} change={change} />
            <UsualParts song={song} change={change} />

            <Section title="Who knows this song">
                <WhoCanPlay song={song} />
            </Section>

            <Section title="Played">
                {song.played.count === 0 ? (
                    <p className="text-sm text-muted">Not played yet.</p>
                ) : (
                    <>
                        <p className="mb-2 flex items-baseline gap-2">
                            <span className="font-display text-3xl leading-none font-bold">{song.played.count}</span>
                            <span className="text-sm text-muted">
                                {song.played.count === 1 ? 'time' : 'times'}
                                {song.played.since ? ` since ${monthYear(song.played.since)}` : ''}
                            </span>
                        </p>
                        <ul className="flex flex-col gap-1 text-sm">
                            {song.played.recent.map((play) => (
                                <li key={`${play.played_at}-${play.set}`} className="flex justify-between gap-3">
                                    {play.jam_id !== null ? (
                                        <Link
                                            to="/jams/$jamId"
                                            params={{ jamId: play.jam_id }}
                                            state={cameFrom(song.title)}
                                            className="focus-visible:outline-2 focus-visible:outline-ink"
                                        >
                                            {play.jam} · {play.set}
                                        </Link>
                                    ) : (
                                        <span>{play.set}</span>
                                    )}
                                    <span className="flex-none text-muted">{jamDate(play.played_at.slice(0, 10))}</span>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </Section>
        </article>
    );
}

type Change = (next: SongWrite, message: string, undo: SongWrite) => void;

/**
 * Who said they can play each part. On the day of a jam, people at it get a "here" (or "going")
 * tag, and a usual part nobody there can play says so.
 */
function WhoCanPlay({ song }: { song: SongPage }) {
    const tonight = song.tonight;
    const at = tonight?.counting === 'here' ? 'here' : 'going';
    const isThere = (personId: number) => tonight?.person_ids.includes(personId) ?? false;
    const listed = new Set(song.players.map((row) => row.part.id));
    const rows = [...song.players, ...(tonight === null ? [] : song.usual_parts.filter((part) => !listed.has(part.id)).map((part) => ({ part, people: [] })))];

    if (rows.length === 0) {
        return <p className="text-sm text-muted">Nobody's said yet.</p>;
    }

    return (
        <dl className="grid grid-cols-[minmax(0,8em)_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            {rows.map((row) => (
                <div key={row.part.id} className="contents">
                    <dt className="text-muted">{row.part.name}</dt>
                    <dd>
                        {row.people.map((person, index) => (
                            <span key={person.id}>
                                {index > 0 ? ', ' : null}
                                {person.kind === 'you' ? 'You' : person.name}
                                {isThere(person.id) ? (
                                    <span className="ml-1 rounded-[3px] border border-live px-1 text-[11px] font-semibold text-live">{at}</span>
                                ) : null}
                            </span>
                        ))}
                        {tonight !== null && !row.people.some((person) => isThere(person.id)) ? (
                            <span className="text-action-ink">
                                {row.people.length > 0 ? ' · ' : null}nobody {at} tonight
                            </span>
                        ) : null}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** Admins mark or unmark a standard; everyone else suggests one. */
function StandardControl({ song, change }: { song: SongPage; change: Change }) {
    if (song.abilities.mark_standard) {
        return song.is_standard ? (
            <LineButton
                onClick={() => change({ kind: 'standard', isStandard: false }, `${song.title} isn't a standard`, { kind: 'standard', isStandard: true })}
            >
                Not a standard
            </LineButton>
        ) : (
            <button
                type="button"
                onClick={() => change({ kind: 'standard', isStandard: true }, `${song.title} is a standard`, { kind: 'standard', isStandard: false })}
                className={cn(lineButton, 'border-dashed border-action-quiet text-action-ink')}
            >
                Mark as a standard
            </button>
        );
    }

    if (song.you_suggested) {
        return <span className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-muted">Suggested · waiting for an admin</span>;
    }

    return song.abilities.suggest_standard ? (
        <button
            type="button"
            onClick={() => change({ kind: 'suggest' }, `Suggested ${song.title} as a standard`, { kind: 'take-back' })}
            className={cn(lineButton, 'border-dashed border-action-quiet text-action-ink')}
        >
            Suggest as a standard
        </button>
    ) : null;
}

function SuggestedNote({ suggestion }: { suggestion: NonNullable<SongPage['suggestion']> }) {
    const who = [suggestion.by.length > 0 ? new Intl.ListFormat('en-GB').format(suggestion.by) : null, suggestion.by_backstage ? 'Backstage' : null].filter(
        Boolean,
    );

    return (
        <p className="rounded-[3px] bg-hint-soft px-3 py-2 text-sm text-hint-ink">
            Suggested as a standard by {new Intl.ListFormat('en-GB').format(who as string[])}
            {suggestion.reason ? ` (${suggestion.reason.toLowerCase()})` : ''}.
        </p>
    );
}

/** "I can play this": the parts listed on the song as chips, one tap each. */
function YourParts({ song, change }: { song: SongPage; change: Change }) {
    const toggle = (part: Part) => {
        const has = song.your_parts.includes(part.id);
        const next = has ? song.your_parts.filter((id) => id !== part.id) : [...song.your_parts, part.id];

        change(
            { kind: 'my-parts', partIds: next },
            has ? `You can't play ${song.title} on ${part.name.toLowerCase()}` : `You can play ${song.title} on ${part.name.toLowerCase()}`,
            { kind: 'my-parts', partIds: song.your_parts },
        );
    };

    return (
        <Section title="I know this song on:">
            <div className="flex flex-wrap gap-2">
                {song.offered_parts.map((part) => {
                    const isYours = song.your_parts.includes(part.id);

                    return (
                        <button
                            key={part.id}
                            type="button"
                            aria-pressed={isYours}
                            onClick={() => toggle(part)}
                            className={cn(chip, isYours ? 'border-you-ink bg-you-soft text-you-ink' : 'border-muted/45')}
                        >
                            {isYours ? <CheckIcon className="size-4" aria-hidden="true" /> : null}
                            {part.name}
                        </button>
                    );
                })}
            </div>
        </Section>
    );
}

/** The parts a new set starts with. Whoever added the song and admins add or rub out parts. */
function UsualParts({ song, change }: { song: SongPage; change: Change }) {
    const [isAdding, setIsAdding] = useState(false);
    const { data: allParts = [] } = useQuery({ ...partsOptions(), enabled: isAdding });
    const ids = song.usual_parts.map((part) => part.id);
    const canEdit = song.abilities.edit;

    return (
        <Section title={canEdit ? 'Parts for this song, tap one to remove' : 'Parts for this song'}>
            {song.usual_parts.length === 0 ? <p className="mb-2 text-sm text-muted">The default parts.</p> : null}
            <div className="flex flex-wrap gap-2">
                {song.usual_parts.map((part) =>
                    canEdit ? (
                        <button
                            key={part.id}
                            type="button"
                            aria-label={`Remove ${part.name}`}
                            onClick={() =>
                                change({ kind: 'usual-parts', partIds: ids.filter((id) => id !== part.id) }, `Removed ${part.name.toLowerCase()}`, {
                                    kind: 'usual-parts',
                                    partIds: ids,
                                })
                            }
                            className={cn(chip, 'border-muted/45')}
                        >
                            {part.name}
                        </button>
                    ) : (
                        <span key={part.id} className={cn(chip, 'border-muted/30 font-medium')}>
                            {part.name}
                        </span>
                    ),
                )}
                {canEdit ? (
                    <button
                        type="button"
                        aria-expanded={isAdding}
                        onClick={() => setIsAdding(!isAdding)}
                        className={cn(chip, 'border-dashed border-action-quiet text-action-ink')}
                    >
                        + Add a part
                    </button>
                ) : null}
            </div>
            {isAdding ? (
                <Line label="Add a part to the usual parts">
                    {allParts
                        .filter((part) => !ids.includes(part.id))
                        .map((part) => (
                            <LineButton
                                key={part.id}
                                onClick={() => {
                                    change({ kind: 'usual-parts', partIds: [...ids, part.id] }, `Added ${part.name.toLowerCase()}`, {
                                        kind: 'usual-parts',
                                        partIds: ids,
                                    });
                                    setIsAdding(false);
                                }}
                            >
                                {part.name}
                            </LineButton>
                        ))}
                    <LineButton onClick={() => setIsAdding(false)}>Close</LineButton>
                </Line>
            ) : null}
        </Section>
    );
}

/** "Add Superstition to": the sets you run that haven't happened yet, one tap each, with Undo. */
function AddToSetLine({ song, onClose }: { song: SongPage; onClose: () => void }) {
    const queryClient = useQueryClient();
    const { offerUndo, tell } = useUndo();
    const [isBusy, setIsBusy] = useState(false);

    const refresh = () => queryClient.invalidateQueries({ queryKey: songbookPageKeys.song(song.id) });
    const run = async (task: () => Promise<void>) => {
        setIsBusy(true);
        try {
            await task();
            onClose();
        } catch (problem) {
            tell(messageOf(problem, "Couldn't add it."));
        } finally {
            setIsBusy(false);
            void refresh();
        }
    };

    return (
        <Line label={`Add ${song.title} to`}>
            <ul className="flex w-full flex-col gap-1.5">
                {song.your_sets.map((set) => (
                    <li key={set.id}>
                        <button
                            type="button"
                            disabled={set.is_on_it || isBusy}
                            aria-label={set.is_on_it ? `${set.name}: already on it` : `Add to ${set.name}`}
                            onClick={() =>
                                void run(async () => {
                                    const setSongId = await addToSet(set.id, song.id, song.title);
                                    offerUndo({
                                        message: `Added ${song.title} to ${set.name}${set.also_on ? ` · also on ${set.also_on}` : ''}`,
                                        onUndo: () => void (setSongId === null ? undefined : rubOutSetSong(setSongId).then(refresh)),
                                    });
                                })
                            }
                            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-[3px] border border-line px-3 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-55"
                        >
                            <span>
                                <span className="font-semibold">{set.name}</span>
                                <span className="block text-xs text-muted">
                                    {set.jam !== null && set.starts_on !== null ? `${set.jam} · ${jamDate(set.starts_on)}` : 'Planned, not on a jam yet'}
                                    {set.is_on_it ? ' · already on it' : set.also_on ? ` · also on ${set.also_on} there` : ''}
                                </span>
                            </span>
                            {set.is_on_it ? null : <span className="font-semibold text-action-ink">Add</span>}
                        </button>
                    </li>
                ))}
            </ul>
            {song.new_set_jam !== null ? (
                <LineButton
                    onClick={() =>
                        void run(async () => {
                            const jam = song.new_set_jam!;
                            const setId = await startSetWith(jam.id, song.id);
                            offerUndo({ message: `Started a set at ${jam.name} with ${song.title}`, onUndo: () => void rubOutSet(setId).then(refresh) });
                        })
                    }
                >
                    + Start a new set at {song.new_set_jam.name}
                </LineButton>
            ) : null}
            <LineButton onClick={onClose}>Close</LineButton>
        </Line>
    );
}

/** Text that whoever can edit taps to write over (dashed underline, like a set's name). */
function EditableText({
    label,
    value,
    canEdit,
    onSave,
    className,
    as: Tag = 'span',
}: {
    label: string;
    value: string;
    canEdit: boolean;
    onSave: (value: string) => void;
    className?: string;
    as?: 'h1' | 'span';
}) {
    const [draft, setDraft] = useState<string | null>(null);

    if (!canEdit) {
        return <Tag className={className}>{value}</Tag>;
    }

    if (draft !== null) {
        const save = () => {
            const next = draft.trim();
            setDraft(null);

            if (next !== '' && next !== value) {
                onSave(next);
            }
        };

        return (
            <input
                aria-label={label}
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={save}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        save();
                    }
                    if (event.key === 'Escape') {
                        setDraft(null);
                    }
                }}
                className={cn(field, Tag === 'h1' ? 'text-xl font-semibold' : 'max-w-xs')}
            />
        );
    }

    return (
        <Tag className={className}>
            <button
                type="button"
                aria-label={`${label}: ${value}. Tap to change`}
                onClick={() => setDraft(value)}
                className="border-b-[1.5px] border-dashed border-action-quiet text-left focus-visible:outline-2 focus-visible:outline-ink"
            >
                {value}
            </button>
        </Tag>
    );
}
