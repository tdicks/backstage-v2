import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SetCard } from '@/components/SetCard';
import { ShieldIcon } from '@/components/ShieldIcon';
import { StatusBadge } from '@/components/StatusBadge';
import { useUndo } from '@/components/UndoToast';
import { useMoveSet } from '@/features/sets/queries';
import { cn } from '@/lib/cn';
import { listInWords } from '@/lib/words';
import { sheetKeys, type JamSheet, type SheetSet } from './queries';
import { freePartsOf } from './freeParts';
import { TheirWords, useLiveSheet, useSharedText } from './liveSheet';
import { ReorderSongs } from './ReorderSongs';
import { sameSongNote } from './sameSong';
import { useSetWrite, type SetWrite } from './setQueries';
import { AddHelperLine, AddSongLine, HandOverLine, Line, LineButton } from './SetLines';
import { ordinal, type SetTonight } from './tonight';
import { useNotPlayedAfterAll } from './tonightQueries';

const textButton = 'min-h-11 text-sm font-semibold underline decoration-muted/45 underline-offset-4 focus-visible:outline-2 focus-visible:outline-ink';

/** The set's name: a line to write on for its owner, saved when they leave it. */
function SetName({ set, isNew, isPage, onRename }: { set: SheetSet; isNew: boolean; isPage: boolean; onRename: (name: string) => void }) {
    const [name, setName] = useState(set.name);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => setName(set.name), [set.name]);

    useEffect(() => {
        if (isNew) {
            inputRef.current?.focus();
            inputRef.current?.select();
        }
    }, [isNew]);

    const save = () => {
        const trimmed = name.trim();

        if (trimmed === '') {
            setName(set.name);
        } else if (trimmed !== set.name) {
            onRename(trimmed);
        }
    };

    const Heading = isPage ? 'h1' : 'h2';

    return (
        <Heading className={cn('font-display leading-tight font-bold', isPage ? 'text-3xl' : 'text-lg')}>
            <input
                ref={inputRef}
                aria-label="Set name"
                value={name}
                size={1}
                onChange={(event) => setName(event.target.value)}
                onBlur={save}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.currentTarget.blur();
                    }
                }}
                className={cn(
                    'w-full border-0 border-b-[1.5px] border-dashed bg-transparent p-0 font-display font-bold focus-visible:outline-none',
                    isPage
                        ? 'field-sizing-content max-w-full min-w-24 border-desk-muted/45 text-3xl text-desk-ink focus-visible:border-desk-ink'
                        : 'border-muted/45 text-lg text-ink focus-visible:border-you-ink',
                )}
            />
        </Heading>
    );
}

/**
 * What the set's about, under who runs it. The people running it write it in place, up to a
 * couple of lines; it saves when they leave it, and emptied it goes.
 */
function SetDescription({
    set,
    canWrite,
    isStarting,
    onSave,
    onStop,
}: {
    set: SheetSet;
    canWrite: boolean;
    isStarting: boolean;
    onSave: (description: string | null) => void;
    onStop: () => void;
}) {
    const shared = useSharedText(set.description ?? '', (text) => {
        const trimmed = text.trim();
        const next = trimmed === '' ? null : trimmed;

        if (next !== set.description) {
            onSave(next);
        }

        onStop();
    });
    const inputRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (isStarting) {
            inputRef.current?.focus();
        }
    }, [isStarting]);

    // What's been typed stays on show while it saves, so nothing under it jumps.
    if (!canWrite || (set.description === null && !isStarting && shared.text.trim() === '' && shared.theirs === null)) {
        return set.description ? <p className="mt-1.5 text-sm leading-snug whitespace-pre-line">{set.description}</p> : null;
    }

    const box = (
        <textarea
            ref={inputRef}
            aria-label={`What ${set.name} is about`}
            value={shared.text}
            rows={1}
            maxLength={200}
            placeholder="What's this set about?"
            onChange={(event) => shared.setText(event.target.value)}
            onFocus={shared.onFocus}
            onBlur={shared.onBlur}
            onKeyDown={(event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    event.currentTarget.blur();
                }
            }}
            className="field-sizing-content mt-1.5 block w-full resize-none border-0 border-b-[1.5px] border-dashed border-muted/45 bg-transparent p-0 text-sm leading-snug text-ink placeholder:text-muted/70 focus-visible:border-you-ink focus-visible:outline-none"
        />
    );

    // Same shape either way, so the box keeps its focus and what's typed while the choice shows.
    return (
        <>
            {box}
            {shared.theirs ? <TheirWords theirs={shared.theirs} onKeep={shared.keepYours} onUse={shared.takeTheirs} /> : null}
        </>
    );
}

type SetOnSheetProps = {
    jamId: number;
    set: SheetSet;
    /** Whether the jam as a whole is taking names, so the set only flags a difference. */
    isJamTakingNames?: boolean;
    /** Just started: the name is ready to write over. */
    isNew?: boolean;
    /** Where the set stands tonight, on the jam's day. */
    tonight?: SetTonight;

    /** The jam's host or an admin has tapped Edit on someone else's set. */
    isEditing?: boolean;
    onEditingChange?: (isEditing: boolean) => void;

    /** Between the header and the songs, e.g. who can see a planned set. */
    note?: ReactNode;

    /** On the jam's sheet (`card`) or on the set's own page (`page`): see SetCard. */
    layout?: 'card' | 'page';
    /** Page: beside the name. */
    status?: ReactNode;
    /** Page: where the set sits, first in its box. */
    where?: ReactNode;
    /** Card: "Open set ›" at the end of the name's line. */
    openLink?: ReactNode;
    /** Page, planned set: what "Not on a jam yet ›" opens, i.e. the jams to schedule it on. */
    scheduleChoices?: ReactNode;

    /** The set's songs (SetSongRow items). */
    children: ReactNode;
};

/**
 * A set on a jam's sheet. For the people running this set, the name can be written over (owner), what
 * it's about written under who runs it, songs added at the end, and under Options (on the line with
 * who runs the set, so a long set needn't be scrolled) collaborators added or removed, songs
 * reordered, sign-ups closed and the set deleted, all with Undo.
 */
export function SetOnSheet({
    jamId,
    set,
    isJamTakingNames = true,
    isNew = false,
    tonight,
    isEditing = false,
    onEditingChange = () => {},
    note,
    layout = 'card',
    status,
    where,
    openLink,
    scheduleChoices,
    children,
}: SetOnSheetProps) {
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(jamId, tell);
    const [isAddingHelper, setIsAddingHelper] = useState(false);
    const [isRemovingHelper, setIsRemovingHelper] = useState(false);
    const [isHandingOver, setIsHandingOver] = useState(false);
    // The set's own controls fold into one quiet button until asked for, at the top (agreed 2026-12-21).
    const [isShowingOptions, setIsShowingOptions] = useState(false);
    const [isWritingDescription, setIsWritingDescription] = useState(false);
    // One Options row open at a time (agreed 2026-12-23): each says how things are and opens on tap.
    const [openRow, setOpenRow] = useState<OptionRowName | null>(null);
    const isPage = layout === 'page';
    // The order before Reorder songs, for its Undo.
    // The song order when its row opened, for Undo.
    const orderAtOpen = useRef<number[]>([]);
    const { abilities } = set;
    const notPlayedAfterAll = useNotPlayedAfterAll(jamId);
    const live = useLiveSheet();
    const isBusy = isEditing || isShowingOptions || isWritingDescription || isAddingHelper || isRemovingHelper || isHandingOver;
    const othersEditing = live.editorsOf(set.id);

    // Others see "Jo is editing" while this set is open to edit here (no locks, agreed 2026-12-21).
    useEffect(() => {
        live.reportEditing(set.id, isBusy);
    }, [live, set.id, isBusy]);

    useEffect(() => () => live.reportEditing(set.id, false), [live, set.id]);
    const moveSet = useMoveSet(tell);
    const queryClient = useQueryClient();
    const sheet = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId));
    const noteFor = (song: { id: number }) => sameSongNote(sheet, song.id, set.id);
    // On the day this lives in the running order; afterwards admins put the record straight here.
    const canResetPlayed = !tonight && abilities.reset_played && set.songs.some((song) => song.played_at !== null || song.is_skipped);

    const write = (change: SetWrite) => setWrite.mutateAsync(change).catch(() => null);

    const collaborators = set.helpers.map((helper) => ({ id: helper.id, name: helper.name, isYou: helper.kind === 'you' }));

    const hasOptions =
        isPage &&
        (abilities.manage ||
            abilities.leave ||
            abilities.manage_helpers ||
            abilities.take_off_jam ||
            abilities.feature ||
            canResetPlayed ||
            scheduleChoices !== undefined);

    // The set itself is changed on its page; on a jam the set is about who plays what (agreed 2026-12-23).
    const footer =
        isPage && abilities.manage ? (
            <div className="flex flex-col pb-3">
                {abilities.manage ? (
                    <AddSongLine
                        isPrimary
                        noteFor={noteFor}
                        onAdd={(song) => {
                            const note = noteFor(song);
                            const before = new Set(set.songs.map((existing) => existing.id));

                            void write({ kind: 'add-song', setId: set.id, songId: song.id }).then((updated) => {
                                const added = updated?.songs.find((candidate) => !before.has(candidate.id));

                                if (added) {
                                    offerUndo({
                                        message: `Added ${song.title}${note ? ` · ${note.text.charAt(0).toLowerCase()}${note.text.slice(1)}` : ''}`,
                                        onUndo: () => void write({ kind: 'rub-out-song', setSongId: added.id }),
                                    });
                                }
                            });
                        }}
                    />
                ) : null}
            </div>
        ) : null;

    const close = () => {
        setOpenRow(null);
        setIsShowingOptions(false);
    };
    const toggleRow = (row: OptionRowName) => setOpenRow(openRow === row ? null : row);
    const place = sheet ? sheet.sets.findIndex((candidate) => candidate.id === set.id) + 1 : 0;
    const runners = [set.owner, ...set.helpers].map((person) => (person.kind === 'you' ? 'you' : person.name));

    const addHelper = isAddingHelper ? (
        <AddHelperLine
            exclude={[set.owner.id, ...set.helpers.map((helper) => helper.id)]}
            onClose={() => setIsAddingHelper(false)}
            onAdd={(person) => {
                void write({ kind: 'add-helper', setId: set.id, personId: person.id });
                offerUndo({
                    message: `Added ${person.name} as a collaborator on ${set.name}`,
                    onUndo: () => void write({ kind: 'remove-helper', setId: set.id, personId: person.id }),
                });
            }}
        />
    ) : null;

    // Removing a collaborator is asked for, so tapping a name never removes anyone (agreed 2026-12-21).
    const removeHelper = isRemovingHelper ? (
        <Line label="Remove which collaborator?" className="border-t-0 pt-1">
            {set.helpers.map((helper) => (
                <LineButton
                    key={helper.id}
                    isQuiet
                    tone="problem"
                    onClick={() => {
                        setIsRemovingHelper(false);
                        void write({ kind: 'remove-helper', setId: set.id, personId: helper.id });
                        offerUndo({
                            message: `Removed ${helper.name} from ${set.name}`,
                            onUndo: () => void write({ kind: 'add-helper', setId: set.id, personId: helper.id }),
                        });
                    }}
                >
                    {helper.name}
                </LineButton>
            ))}
            <LineButton onClick={() => setIsRemovingHelper(false)}>Cancel</LineButton>
        </Line>
    ) : null;

    const handOver = isHandingOver ? (
        <HandOverLine
            setName={set.name}
            owner={set.owner}
            collaborators={set.helpers}
            onClose={() => setIsHandingOver(false)}
            onHandOver={(person) => {
                const previous = set.owner;
                const wasCollaborator = set.helpers.some((helper) => helper.id === person.id);

                setIsHandingOver(false);
                void write({ kind: 'hand-over', setId: set.id, personId: person.id });
                offerUndo({
                    message: `${person.name} runs ${set.name} now`,
                    onUndo: () => void write({ kind: 'hand-over', setId: set.id, personId: previous.id, previousOwnerStays: wasCollaborator, undo: true }),
                });
            }}
        />
    ) : null;

    const unschedule = () => {
        const move = { setId: set.id, fromJamId: jamId, toJamId: null };

        close();
        void moveSet
            .mutateAsync(move)
            .then(() =>
                offerUndo({
                    message: `Unscheduled ${set.name}`,
                    onUndo: () => moveSet.mutate({ setId: set.id, fromJamId: null, toJamId: jamId }),
                }),
            )
            .catch(() => null);
    };

    const toggleSignUps = () => {
        const wasTaking = set.is_taking_names_on_set;

        close();
        void write({ kind: 'update', setId: set.id, changes: { is_taking_names: !wasTaking } });
        offerUndo({
            message: wasTaking ? `Closed sign-ups on ${set.name}` : `Sign-ups open again on ${set.name}`,
            onUndo: () => void write({ kind: 'update', setId: set.id, changes: { is_taking_names: wasTaking } }),
        });
    };

    const toggleFeatured = () => {
        const wasFeatured = set.is_featured;

        close();
        void write({ kind: 'update', setId: set.id, changes: { is_featured: !wasFeatured } });
        offerUndo({
            message: wasFeatured ? `Stopped featuring ${set.name}` : `Featured ${set.name}`,
            onUndo: () => void write({ kind: 'update', setId: set.id, changes: { is_featured: wasFeatured } }),
        });
    };

    const options = isShowingOptions ? (
        <div role="group" aria-label={`${set.name} options`} className="line-open border-t border-dashed border-rule">
            {set.is_planned && scheduleChoices ? (
                <OptionRow label="Not on a jam yet" detail="Schedule it on a jam" isOpen={openRow === 'place'} onClick={() => toggleRow('place')}>
                    {scheduleChoices}
                </OptionRow>
            ) : null}
            {!set.is_planned && abilities.take_off_jam ? (
                <OptionRow
                    label={sheet ? `On ${sheet.name}` : 'On a jam'}
                    detail={[place > 0 ? `${ordinal(place)} up of ${sheet?.sets.length ?? place}` : null, 'unschedule'].filter(Boolean).join(' · ')}
                    isOpen={openRow === 'place'}
                    onClick={() => toggleRow('place')}
                >
                    <Line label={`Take ${set.name} off ${sheet?.name ?? 'the jam'}? It keeps its songs and names.`} className="border-t-0 pt-0">
                        <LineButton isQuiet onClick={unschedule}>
                            Unschedule
                        </LineButton>
                    </Line>
                </OptionRow>
            ) : null}
            {abilities.manage && !set.is_planned ? (
                <OptionRow
                    label={set.is_taking_names_on_set ? 'Sign-ups open' : 'Sign-ups closed'}
                    detail={set.is_taking_names_on_set ? 'Anyone can put their name down' : 'Only the people running it can put names down'}
                    isOpen={openRow === 'signups'}
                    onClick={() => toggleRow('signups')}
                >
                    <Line label="" className="border-t-0 pt-0 [&>span:first-child]:sr-only">
                        <LineButton isQuiet onClick={toggleSignUps}>
                            {set.is_taking_names_on_set ? 'Close sign-ups' : 'Open sign-ups'}
                        </LineButton>
                    </Line>
                </OptionRow>
            ) : null}
            {abilities.manage && set.songs.length > 1 ? (
                <OptionRow
                    label="Song order"
                    detail={
                        openRow === 'order'
                            ? 'Drag ≡ or use the arrows'
                            : listInWords(set.songs.slice(0, 3).map((song) => song.title)) + (set.songs.length > 3 ? '…' : '')
                    }
                    isOpen={openRow === 'order'}
                    onClick={() => {
                        orderAtOpen.current = set.songs.map((song) => song.id);
                        toggleRow('order');
                    }}
                >
                    <ReorderSongs
                        set={set}
                        onReorder={(songs, moved, wentUp) => {
                            const before = orderAtOpen.current;
                            void write({ kind: 'reorder', setId: set.id, setSongIds: songs.map((song) => song.id) });
                            // Undo puts the whole order back as it was when the row opened.
                            offerUndo({
                                message: `Moved ${moved.title} ${wentUp ? 'up' : 'down'}`,
                                onUndo: () => void write({ kind: 'reorder', setId: set.id, setSongIds: before, undo: true }),
                            });
                        }}
                    />
                </OptionRow>
            ) : null}
            {abilities.manage_helpers || abilities.leave || abilities.hand_over ? (
                <OptionRow label="Run by" detail={listInWords(runners)} isOpen={openRow === 'runby'} onClick={() => toggleRow('runby')}>
                    {addHelper ?? removeHelper ?? handOver ?? (
                        <Line label="" className="border-t-0 pt-0 [&>span:first-child]:sr-only">
                            {abilities.manage_helpers ? (
                                <LineButton isQuiet onClick={() => setIsAddingHelper(true)}>
                                    + Add a collaborator
                                </LineButton>
                            ) : null}
                            {abilities.manage_helpers && set.helpers.length > 0 ? (
                                <LineButton isQuiet onClick={() => setIsRemovingHelper(true)}>
                                    − Remove a collaborator
                                </LineButton>
                            ) : null}
                            {abilities.hand_over ? (
                                <LineButton isQuiet onClick={() => setIsHandingOver(true)}>
                                    Hand over to…
                                </LineButton>
                            ) : null}
                            {abilities.leave ? (
                                <LineButton
                                    isQuiet
                                    onClick={() => {
                                        const you = set.helpers.find((helper) => helper.kind === 'you');

                                        if (you) {
                                            close();
                                            void write({ kind: 'remove-helper', setId: set.id, personId: you.id });
                                            tell(`You're no longer a collaborator on ${set.name}`);
                                        }
                                    }}
                                >
                                    Stop collaborating
                                </LineButton>
                            ) : null}
                        </Line>
                    )}
                </OptionRow>
            ) : null}
            {abilities.manage ? (
                <OptionRow
                    label={abilities.rename ? 'Name and description' : 'Description'}
                    detail={set.description ?? 'No description yet'}
                    onClick={() => {
                        close();
                        setIsWritingDescription(true);
                    }}
                />
            ) : null}
            {abilities.feature ? (
                <OptionRow
                    label={set.is_featured ? '★ Featured' : 'Not featured'}
                    detail="A featured set shows first on the jam, with a gold edge"
                    isOpen={openRow === 'feature'}
                    onClick={() => toggleRow('feature')}
                >
                    <Line label="" className="border-t-0 pt-0 [&>span:first-child]:sr-only">
                        <LineButton isQuiet onClick={toggleFeatured}>
                            {set.is_featured ? 'Stop featuring' : '★ Feature this set'}
                        </LineButton>
                    </Line>
                </OptionRow>
            ) : null}
            {canResetPlayed ? (
                <OptionRow label="Played" detail="Put it back as not played" isOpen={openRow === 'played'} onClick={() => toggleRow('played')}>
                    <Line label="" className="border-t-0 pt-0 [&>span:first-child]:sr-only">
                        <LineButton
                            isQuiet
                            onClick={() => {
                                close();
                                notPlayedAfterAll(set);
                            }}
                        >
                            Not played after all
                        </LineButton>
                    </Line>
                </OptionRow>
            ) : null}
            {abilities.manage ? (
                <div className="flex justify-end border-t border-rule pt-1">
                    <button
                        type="button"
                        onClick={() => {
                            close();
                            void write({ kind: 'rub-out-set', setId: set.id });
                            offerUndo({ message: `Deleted ${set.name}`, onUndo: () => void write({ kind: 'restore-set', setId: set.id }) });
                        }}
                        className={cn(textButton, 'min-h-10 text-[13px] font-normal text-muted')}
                    >
                        Delete set
                    </button>
                </div>
            ) : null}
        </div>
    ) : null;

    return (
        <SetCard
            layout={layout}
            status={status}
            where={where}
            openLink={openLink}
            title={set.name}
            heading={
                isPage && abilities.rename ? (
                    <SetName
                        set={set}
                        isNew={isNew}
                        isPage={layout === 'page'}
                        onRename={(name) => void write({ kind: 'update', setId: set.id, changes: { name } })}
                    />
                ) : undefined
            }
            organiser={set.owner.name}
            isYours={set.owner.kind === 'you'}
            isFeatured={set.is_featured}
            collaborators={collaborators}
            isTakingNames={set.is_taking_names}
            isJamTakingNames={isJamTakingNames}
            footer={footer}
            badge={tonight ? <TonightBadge tonight={tonight} /> : undefined}
            freeParts={freePartsOf(set)}
            action={
                isPage && set.edit_as !== null && !isEditing ? (
                    <button
                        type="button"
                        aria-label={`Edit ${set.name}`}
                        onClick={() => onEditingChange(true)}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-[3px] border border-action px-2 text-xs font-semibold text-action-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        <ShieldIcon />
                        Edit
                    </button>
                ) : undefined
            }
            note={
                othersEditing.length > 0 || note ? (
                    <>
                        {othersEditing.length > 0 ? (
                            <p className="mb-1 text-xs text-muted">
                                <span aria-hidden="true">✎ </span>
                                {listInWords(othersEditing)} {othersEditing.length === 1 ? 'is' : 'are'} editing this set{isBusy ? ' too' : ''}
                            </p>
                        ) : null}
                        {note}
                    </>
                ) : undefined
            }
            runByAction={
                hasOptions ? (
                    <button
                        type="button"
                        aria-expanded={isShowingOptions}
                        className={cn(textButton, 'min-h-8', isShowingOptions ? 'no-underline' : 'text-muted')}
                        onClick={() => {
                            setIsShowingOptions(!isShowingOptions);
                            setOpenRow(null);
                        }}
                    >
                        Options <span aria-hidden="true">{isShowingOptions ? '▴' : '▾'}</span>
                    </button>
                ) : undefined
            }
            description={
                <SetDescription
                    set={set}
                    canWrite={isPage && abilities.manage}
                    isStarting={isWritingDescription}
                    onSave={(description) => void write({ kind: 'update', setId: set.id, changes: { description } })}
                    onStop={() => setIsWritingDescription(false)}
                />
            }
            options={options}
            editingBar={
                set.edit_as !== null && isEditing ? (
                    <p className="-mx-4 -mt-3 mb-2.5 flex items-center gap-1.5 rounded-t-[4px] bg-action-soft px-4 py-1 text-xs font-semibold text-action-ink">
                        <ShieldIcon />
                        <span>Editing as {set.edit_as}</span>
                        <button
                            type="button"
                            onClick={() => onEditingChange(false)}
                            className="ml-auto inline-flex min-h-7 items-center rounded-[3px] bg-ink px-3 text-xs font-semibold text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                            Done
                        </button>
                    </p>
                ) : undefined
            }
        >
            {children}
        </SetCard>
    );
}

/** "On now", "2nd up", "Played" or "Skipped tonight" in a set's header. */
function TonightBadge({ tonight }: { tonight: SetTonight }) {
    switch (tonight.state) {
        case 'on_now':
            return <StatusBadge status="on-now" />;
        case 'played':
            return <StatusBadge status="played" />;
        case 'skipped':
            return <StatusBadge status="finished" label="Skipped tonight" />;
        default:
            return tonight.place === null ? null : <StatusBadge status="taking-names" label={`${ordinal(tonight.place)} up`} />;
    }
}

type OptionRowName = 'place' | 'signups' | 'order' | 'runby' | 'feature' | 'played';

/**
 * A row in a set's Options (calmer style, agreed 2026-12-23): how things are now in a word or two,
 * a quiet detail under it, and › to open what changes it.
 */
function OptionRow({
    label,
    detail,
    isOpen,
    onClick,
    children,
}: {
    label: string;
    detail?: string;
    isOpen?: boolean;
    onClick: () => void;
    children?: ReactNode;
}) {
    return (
        <div className="border-t border-rule first:border-t-0">
            <button
                type="button"
                aria-expanded={children === undefined ? undefined : isOpen}
                onClick={onClick}
                className="flex min-h-12 w-full items-center gap-2.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-ink"
            >
                <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold">{label}</span>
                    {detail ? <span className="block truncate text-[12.5px] text-muted">{detail}</span> : null}
                </span>
                <ChevronRightIcon className={cn('size-[18px] flex-none text-muted transition-transform', isOpen && 'rotate-90')} aria-hidden="true" />
            </button>
            {isOpen && children ? <div className="pb-2">{children}</div> : null}
        </div>
    );
}
