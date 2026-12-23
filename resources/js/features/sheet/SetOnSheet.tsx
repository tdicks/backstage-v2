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
import { AddHelperLine, AddSongLine, Line, LineButton } from './SetLines';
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
    children,
}: SetOnSheetProps) {
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(jamId, tell);
    const [isAddingHelper, setIsAddingHelper] = useState(false);
    const [isRemovingHelper, setIsRemovingHelper] = useState(false);
    // The set's own controls fold into one quiet button until asked for, at the top (agreed 2026-12-21).
    const [isShowingOptions, setIsShowingOptions] = useState(false);
    const [isWritingDescription, setIsWritingDescription] = useState(false);
    // The order before Reorder songs, for its Undo.
    const [orderBefore, setOrderBefore] = useState<number[] | null>(null);
    const { abilities } = set;
    const notPlayedAfterAll = useNotPlayedAfterAll(jamId);
    const live = useLiveSheet();
    const isBusy = isEditing || isShowingOptions || isWritingDescription || isAddingHelper || isRemovingHelper || orderBefore !== null;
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

    const hasOptions = abilities.manage || abilities.leave || abilities.manage_helpers || abilities.take_off_jam || abilities.feature || canResetPlayed;

    const footer = abilities.manage ? (
        <div className="flex flex-col">
            {abilities.manage ? (
                <AddSongLine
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

    // Opened from Options, so it sits where Options opens.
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

    // Removing a collaborator is asked for under Options, so tapping a name never removes anyone (agreed 2026-12-21).
    const removeHelper = isRemovingHelper ? (
        <Line label="Remove which collaborator?" className="border-t-0 border-b border-solid border-rule pt-2 pb-2.5">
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

    const options = isShowingOptions ? (
        <Line label={`${set.name} options`} className="border-t-0 border-b border-solid border-rule pt-2 pb-2.5 [&>span:first-child]:sr-only">
            {abilities.manage && set.description === null && !isWritingDescription ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        setIsWritingDescription(true);
                        setIsShowingOptions(false);
                    }}
                >
                    + Add a description
                </LineButton>
            ) : null}
            {abilities.manage && set.songs.length > 1 ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        setOrderBefore(set.songs.map((song) => song.id));
                        setIsShowingOptions(false);
                    }}
                >
                    <span aria-hidden="true">⇅</span> Reorder songs
                </LineButton>
            ) : null}

            {abilities.manage_helpers && !isAddingHelper ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        setIsAddingHelper(true);
                        setIsShowingOptions(false);
                    }}
                >
                    + Add a collaborator
                </LineButton>
            ) : null}
            {abilities.manage_helpers && set.helpers.length > 0 ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        setIsRemovingHelper(true);
                        setIsAddingHelper(false);
                        setIsShowingOptions(false);
                    }}
                >
                    − Remove a collaborator
                </LineButton>
            ) : null}
            {abilities.manage && !set.is_planned ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        const wasTaking = set.is_taking_names_on_set;

                        void write({ kind: 'update', setId: set.id, changes: { is_taking_names: !wasTaking } });
                        offerUndo({
                            message: wasTaking ? `Closed sign-ups on ${set.name}` : `Sign-ups open again on ${set.name}`,
                            onUndo: () => void write({ kind: 'update', setId: set.id, changes: { is_taking_names: wasTaking } }),
                        });
                        setIsShowingOptions(false);
                    }}
                >
                    {set.is_taking_names_on_set ? 'Close sign-ups' : 'Open sign-ups'}
                </LineButton>
            ) : null}
            {abilities.feature ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        const wasFeatured = set.is_featured;

                        void write({ kind: 'update', setId: set.id, changes: { is_featured: !wasFeatured } });
                        offerUndo({
                            message: wasFeatured ? `Stopped featuring ${set.name}` : `Featured ${set.name}`,
                            onUndo: () => void write({ kind: 'update', setId: set.id, changes: { is_featured: wasFeatured } }),
                        });
                        setIsShowingOptions(false);
                    }}
                >
                    {set.is_featured ? 'Stop featuring' : '★ Feature this set'}
                </LineButton>
            ) : null}
            {canResetPlayed ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        notPlayedAfterAll(set);
                        setIsShowingOptions(false);
                    }}
                >
                    Not played after all
                </LineButton>
            ) : null}
            {abilities.take_off_jam ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        const move = { setId: set.id, fromJamId: jamId, toJamId: null };

                        void moveSet
                            .mutateAsync(move)
                            .then(() =>
                                offerUndo({
                                    message: `Unscheduled ${set.name}`,
                                    onUndo: () => moveSet.mutate({ setId: set.id, fromJamId: null, toJamId: jamId }),
                                }),
                            )
                            .catch(() => null);
                    }}
                >
                    Unschedule
                </LineButton>
            ) : null}
            {abilities.leave ? (
                <LineButton
                    isQuiet
                    onClick={() => {
                        const you = set.helpers.find((helper) => helper.kind === 'you');

                        if (you) {
                            void write({ kind: 'remove-helper', setId: set.id, personId: you.id });
                            tell(`You're no longer a collaborator on ${set.name}`);
                        }
                    }}
                >
                    Stop collaborating
                </LineButton>
            ) : null}
            {abilities.manage ? (
                <LineButton
                    isQuiet
                    tone="problem"
                    onClick={() => {
                        void write({ kind: 'rub-out-set', setId: set.id });
                        offerUndo({ message: `Deleted ${set.name}`, onUndo: () => void write({ kind: 'restore-set', setId: set.id }) });
                    }}
                >
                    Delete this set
                </LineButton>
            ) : null}
            <LineButton onClick={() => setIsShowingOptions(false)}>Close</LineButton>
        </Line>
    ) : null;

    const finishReordering = () => {
        const before = orderBefore;
        setOrderBefore(null);

        if (before !== null && before.some((id, index) => id !== set.songs[index]?.id)) {
            offerUndo({
                message: `Reordered ${set.name}`,
                onUndo: () => void write({ kind: 'reorder', setId: set.id, setSongIds: before, undo: true }),
            });
        }
    };

    return (
        <SetCard
            layout={layout}
            status={status}
            where={where}
            openLink={openLink}
            title={set.name}
            heading={
                abilities.rename ? (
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
                set.edit_as !== null && !isEditing ? (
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
                        onClick={() => setIsShowingOptions(!isShowingOptions)}
                    >
                        Options <span aria-hidden="true">{isShowingOptions ? '▴' : '▾'}</span>
                    </button>
                ) : undefined
            }
            description={
                <SetDescription
                    set={set}
                    canWrite={abilities.manage}
                    isStarting={isWritingDescription}
                    onSave={(description) => void write({ kind: 'update', setId: set.id, changes: { description } })}
                    onStop={() => setIsWritingDescription(false)}
                />
            }
            options={
                <>
                    {options}
                    {addHelper}
                    {removeHelper}
                </>
            }
            replaces={
                orderBefore !== null && abilities.manage ? (
                    <ReorderSongs
                        set={set}
                        onReorder={(songs) => void write({ kind: 'reorder', setId: set.id, setSongIds: songs.map((song) => song.id) })}
                        onDone={finishReordering}
                    />
                ) : undefined
            }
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
