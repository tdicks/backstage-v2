import { SongLinks } from '@/components/SongLinks';
import { CheckIcon, StarIcon } from '@heroicons/react/20/solid';
import { ClockIcon, UserIcon } from '@heroicons/react/24/outline';
import { Placeholder } from '@/components/Placeholder';
import { cameFrom } from '@/components/BackLink';
import { DeskHeading } from '@/components/DeskHeading';
import { Fact } from '@/components/Fact';
import { PersonFace } from '@/components/PersonFace';
import { PersonLink, PersonName } from '@/components/PersonLink';
import { rowList, RowSign, rowTap, RowWords } from '@/components/Row';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId, useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { messageOf } from '@/features/sheet/queries';
import { lineButton, minutes } from '@/features/sheet/SetLines';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { Tag } from '@/lib/status';
import { addToSet, rubOutSet, rubOutSetSong, songbookPageKeys, songPageOptions, startSetWith, useSongWrite, type SongPage, type SongWrite } from './queries';
import { Tray, TrayRow, TrayRows } from '@/features/sheet/Tray';
import { ToolWord } from '@/components/ToolWord';

const chip =
    'inline-flex min-h-11 items-center gap-1 rounded-[3px] border-[1.5px] px-3 text-body font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** How many played sets show before "See all" (agreed 2026-12-29). */
const PLAYED_SHOWN = 5;

type Part = { id: number; name: string };

/** A section on the desk: its heading, then its paper card (agreed 2026-12-29). */
function DeskSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
    const id = useId();

    return (
        <section aria-labelledby={id} className="mt-3 flex flex-col gap-2">
            <DeskHeading id={id} action={action}>
                {title}
            </DeskHeading>
            {children}
        </section>
    );
}

function monthYear(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(new Date(iso));
}

/**
 * A song's page (agreed 2026-12-29, mock-up https://claude.ai/artifact/7KkwJd1ypK51739nALnt8J), laid
 * out like a set's page: the title and artist on the desk, a box of facts and links, then What you
 * play, Who knows this song and Sets. Fixing the title, artist, usual parts and standards is back
 * office work; members can suggest a standard.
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
    const canAdd = song.your_sets.length > 0 || song.new_set_jam !== null;

    return (
        <>
            <header>
                <h1 className="text-title text-desk-ink">{song.title}</h1>
                <p className="mt-1 text-body text-desk-muted">{song.artist}</p>
            </header>

            <section aria-label={`About ${song.title}`} className="paper flex flex-col gap-3 rounded-[4px] px-4 py-3">
                {song.is_standard || song.duration_seconds || song.added_by ? (
                    <div className="flex flex-col">
                        {song.is_standard ? (
                            <Fact Icon={StarIcon} className="[&_svg]:text-feature">
                                Standard
                            </Fact>
                        ) : null}
                        {song.duration_seconds ? <Fact Icon={ClockIcon}>{minutes(song.duration_seconds)}</Fact> : null}
                        {song.added_by ? (
                            <Fact Icon={UserIcon}>
                                Added by {song.added_by.kind === 'you' ? <span className="font-semibold text-you-ink">you</span> : <PersonName person={song.added_by} from={song.title} />}
                            </Fact>
                        ) : null}
                    </div>
                ) : null}
                <SongLinks song={song}>
                    <SuggestStandard song={song} change={change} />
                </SongLinks>
                {canAdd ? (
                    <button
                        type="button"
                        aria-expanded={line === 'add-to-set'}
                        data-tray-opener=""
                        onClick={() => setLine(line === 'add-to-set' ? null : 'add-to-set')}
                        className={cn(lineButton, 'min-h-12 w-full justify-center border-dashed border-action-quiet text-action-ink')}
                    >
                        + Add to one of your sets
                    </button>
                ) : null}
                {line === 'add-to-set' ? <AddToSetLine song={song} onClose={() => setLine(null)} /> : null}
                {song.suggestion && !song.is_standard ? <SuggestedNote suggestion={song.suggestion} /> : null}
            </section>

            <YourParts song={song} change={change} />

            <DeskSection title="Who knows this song">
                <WhoCanPlay song={song} />
            </DeskSection>

            <SongSets song={song} />
        </>
    );
}

type Change = (next: SongWrite, message: string, undo: SongWrite) => void;

/**
 * Who said they can play each part, a row each: their faces, then their names, which open their
 * cards. On the day of a jam, people at it get a "Here" (or "Going") tag, and a usual part nobody
 * there can play says so.
 */
function WhoCanPlay({ song }: { song: SongPage }) {
    const tonight = song.tonight;
    const at = tonight?.counting === 'here' ? 'here' : 'going';
    const isThere = (personId: number) => tonight?.person_ids.includes(personId) ?? false;
    const listed = new Set(song.players.map((row) => row.part.id));
    const rows = [...song.players, ...(tonight === null ? [] : song.usual_parts.filter((part) => !listed.has(part.id)).map((part) => ({ part, people: [] })))];

    if (rows.length === 0) {
        return <p className="paper rounded-[4px] px-4 py-3 text-body text-muted">Nobody's said yet.</p>;
    }

    return (
        <ul className={cn('paper rounded-[4px] px-4', rowList)}>
            {rows.map((row) => (
                <li key={row.part.id} className="flex min-h-13 items-center gap-3 py-2.5 text-body">
                    <span className="w-28 flex-none text-muted">{row.part.name}</span>
                    {row.people.length > 0 ? (
                        <span aria-hidden="true" className="flex flex-none">
                            {row.people.slice(0, 3).map((person, index) => (
                                <PersonFace
                                    key={person.id}
                                    name={person.name}
                                    photoUrl={person.photo_url}
                                    isYou={person.kind === 'you'}
                                    className={cn('size-7 text-tag ring-2 ring-surface', index > 0 && '-ml-1.5')}
                                />
                            ))}
                        </span>
                    ) : null}
                    <span className="min-w-0">
                        {row.people.map((person, index) => (
                            <span key={person.id}>
                                {index === 0 ? null : index === row.people.length - 1 ? ' and ' : ', '}
                                {person.kind === 'you' ? (
                                    <span className="font-semibold text-you-ink">You</span>
                                ) : person.kind === 'former' ? (
                                    person.name
                                ) : (
                                    <PersonLink personId={person.id} from={song.title}>
                                        {person.name}
                                    </PersonLink>
                                )}
                                {isThere(person.id) ? (
                                    <Tag tone="done" className="ml-1.5">
                                        {at === 'here' ? 'Here' : 'Going'}
                                    </Tag>
                                ) : null}
                            </span>
                        ))}
                        {tonight !== null && !row.people.some((person) => isThere(person.id)) ? (
                            <span className="text-action-ink">
                                {row.people.length > 0 ? ' · ' : null}nobody {at} {tonight.day_word}
                            </span>
                        ) : null}
                    </span>
                </li>
            ))}
        </ul>
    );
}

/**
 * The sets the song is on (agreed 2026-12-29): coming up, then played, newest first, each row opening
 * the set's page. Played shows five and unfolds the rest in place.
 */
function SongSets({ song }: { song: SongPage }) {
    const [isAllPlayed, setIsAllPlayed] = useState(false);
    const { count, since, sets: played } = song.played;
    const shownPlayed = isAllPlayed ? played : played.slice(0, PLAYED_SHOWN);
    const timesPlayed =
        count === 0 ? null : (
            <span className="text-detail text-desk-muted">
                Played {count === 1 ? 'once' : `${count} times`}
                {since ? ` since ${monthYear(since)}` : ''}
            </span>
        );

    return (
        <DeskSection title="Sets" action={timesPlayed}>
            {song.coming_up.length === 0 && played.length === 0 ? <p className="text-body text-desk-muted">Not on any sets yet.</p> : null}
            {song.coming_up.length > 0 ? (
                <div>
                    <DeskHeading level={3}>Coming up</DeskHeading>
                    <ul className={cn('paper rounded-[4px] px-4', rowList)}>
                        {song.coming_up.map((set) => (
                            <li key={set.set_id}>
                                <SetRow
                                    setId={set.set_id}
                                    name={set.set}
                                    from={song.title}
                                    detail={set.jam !== null && set.starts_on !== null ? `${set.jam} · ${jamDate(set.starts_on)}` : 'Planned · not on a jam yet'}
                                />
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
            {played.length > 0 ? (
                <div className={cn(song.coming_up.length > 0 && 'mt-2')}>
                    <DeskHeading level={3}>Played</DeskHeading>
                    <ul className={cn('paper rounded-[4px] px-4', rowList)}>
                        {shownPlayed.map((play) => (
                            <li key={`${play.set_id}-${play.played_at}`}>
                                <SetRow
                                    setId={play.set_id}
                                    name={play.set}
                                    from={song.title}
                                    detail={[play.jam, jamDate(play.played_at.slice(0, 10))].filter(Boolean).join(' · ')}
                                />
                            </li>
                        ))}
                        {!isAllPlayed && played.length > PLAYED_SHOWN ? (
                            <li>
                                <button type="button" aria-expanded={false} onClick={() => setIsAllPlayed(true)} className={rowTap}>
                                    <RowWords title={`See all ${played.length}`} />
                                    <RowSign kind="open" />
                                </button>
                            </li>
                        ) : null}
                    </ul>
                </div>
            ) : null}
        </DeskSection>
    );
}

function SetRow({ setId, name, detail, from }: { setId: number; name: string; detail: string; from: string }) {
    return (
        <Link to="/sets/$setId" params={{ setId }} state={cameFrom(from)} className={rowTap}>
            <RowWords title={name} detail={detail} />
            <RowSign kind="page" />
        </Link>
    );
}

/** Members suggest a standard; admins choose the standards in the back office (agreed 2026-12-29). */
function SuggestStandard({ song, change }: { song: SongPage; change: Change }) {
    if (song.abilities.mark_standard || song.is_standard) {
        return null;
    }

    if (song.you_suggested) {
        return <span className="inline-flex min-h-11 items-center px-1 text-detail font-medium text-muted">Suggested · waiting for an admin</span>;
    }

    return song.abilities.suggest_standard ? (
        <ToolWord onClick={() => change({ kind: 'suggest' }, `Suggested ${song.title} as a standard`, { kind: 'take-back' })}>Suggest as a standard</ToolWord>
    ) : null;
}

function SuggestedNote({ suggestion }: { suggestion: NonNullable<SongPage['suggestion']> }) {
    const who = [suggestion.by.length > 0 ? new Intl.ListFormat('en-GB').format(suggestion.by) : null, suggestion.by_backstage ? 'Backstage' : null].filter(
        Boolean,
    );

    return (
        <p className="rounded-[3px] bg-hint-soft px-3 py-2 text-body text-hint-ink">
            Suggested as a standard by {new Intl.ListFormat('en-GB').format(who as string[])}
            {suggestion.reason ? ` (${suggestion.reason.toLowerCase()})` : ''}.
        </p>
    );
}

/** What you play: the parts listed on the song as chips, one tap each, blue with a tick when you can. */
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
        <DeskSection title="What you play">
            <div className="paper rounded-[4px] px-4 py-3">
                <p className="mb-2 text-detail text-muted">Tap each part you can play on this song.</p>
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
            </div>
        </DeskSection>
    );
}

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
            tell(messageOf(problem, "Couldn't add the song."));
        } finally {
            setIsBusy(false);
            void refresh();
        }
    };

    return (
        <Tray label={`Add ${song.title} to`} pointAt="opener" className="mt-0">
            <TrayRows>
                {song.your_sets.map((set) => (
                    <TrayRow
                        key={set.id}
                        mark="+"
                        tone="go"
                        isDim={set.is_on_it}
                        isDisabled={set.is_on_it || isBusy}
                        label={set.is_on_it ? `${set.name}: already on the set` : `Add to ${set.name}`}
                        title={set.name}
                        detail={
                            (set.jam !== null && set.starts_on !== null ? `${set.jam} · ${jamDate(set.starts_on)}` : 'Planned, not scheduled yet') +
                            (set.is_on_it ? ' · already on the set' : set.also_on ? ` · also on ${set.also_on} there` : '')
                        }
                        onClick={() =>
                            void run(async () => {
                                const setSongId = await addToSet(set.id, song.id, song.title);
                                offerUndo({
                                    message: `Added ${song.title} to ${set.name}${set.also_on ? ` · also on ${set.also_on}` : ''}`,
                                    onUndo: () => void (setSongId === null ? undefined : rubOutSetSong(setSongId).then(refresh)),
                                });
                            })
                        }
                    />
                ))}
                {song.new_set_jam !== null ? (
                    <TrayRow
                        mark="+"
                        tone="go"
                        isDisabled={isBusy}
                        label={`+ Start a new set at ${song.new_set_jam.name}`}
                        title="Start a new set"
                        detail={`At ${song.new_set_jam.name}`}
                        onClick={() =>
                            void run(async () => {
                                const jam = song.new_set_jam!;
                                const setId = await startSetWith(jam.id, song.id);
                                offerUndo({ message: `Started a set at ${jam.name} with ${song.title}`, onUndo: () => void rubOutSet(setId).then(refresh) });
                            })
                        }
                    />
                ) : null}
            </TrayRows>
        </Tray>
    );
}

