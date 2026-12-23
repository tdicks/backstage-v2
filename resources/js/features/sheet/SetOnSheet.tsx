import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { Cog6ToothIcon } from '@heroicons/react/24/outline';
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

const fieldClass =
    'block w-full rounded-[3px] border border-line bg-white/70 px-3 py-2 text-[15px] text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-you-ink';
const labelClass = 'mt-1.5 mb-1 block text-[12.5px] font-semibold text-muted';

/** The set's name, in Options (owner, host, admin): saved when they leave it; emptied it goes back. */
function NameField({ set, onRename }: { set: SheetSet; onRename: (name: string) => void }) {
    const [name, setName] = useState(set.name);

    useEffect(() => setName(set.name), [set.name]);

    const save = () => {
        const trimmed = name.trim();

        if (trimmed === '') {
            setName(set.name);
        } else if (trimmed !== set.name) {
            onRename(trimmed);
        }
    };

    return (
        <label className="block">
            <span className={labelClass}>Name</span>
            <input
                name="name"
                value={name}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
                onBlur={save}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.currentTarget.blur();
                    }
                }}
                className={cn(fieldClass, 'min-h-11')}
            />
        </label>
    );
}

/**
 * What the set's about, in Options (the people running it): up to 200 characters, saved when they
 * leave it, emptied it goes. Someone else typing here at the same time is shown, as before.
 */
function DescriptionField({ set, onSave }: { set: SheetSet; onSave: (description: string | null) => void }) {
    const shared = useSharedText(set.description ?? '', (text) => {
        const trimmed = text.trim();
        const next = trimmed === '' ? null : trimmed;

        if (next !== set.description) {
            onSave(next);
        }
    });
    const left = 200 - shared.text.length;

    return (
        <div>
            <label className="block">
                <span className={labelClass}>Description</span>
                <textarea
                    name="description"
                    value={shared.text}
                    rows={3}
                    maxLength={200}
                    placeholder="What's this set about?"
                    onChange={(event) => shared.setText(event.target.value)}
                    onFocus={shared.onFocus}
                    onBlur={shared.onBlur}
                    className={cn(fieldClass, 'min-h-20 resize-y leading-snug placeholder:text-muted/70')}
                />
            </label>
            <p className="mt-0.5 text-right text-xs text-muted" aria-live="polite">
                {left} left
            </p>
            {shared.theirs ? <TheirWords theirs={shared.theirs} onKeep={shared.keepYours} onUse={shared.takeTheirs} /> : null}
        </div>
    );
}

/** On or off in one tap, like the Notifications settings: the row says what it is, the switch how it is. */
function SwitchRow({ label, detail, isOn, onToggle }: { label: string; detail: string; isOn: boolean; onToggle: () => void }) {
    return (
        <div className="flex min-h-13 items-center gap-2.5 border-t border-rule py-1.5 first:border-t-0">
            <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold">{label}</span>
                <span className="block text-[12.5px] text-muted">{detail}</span>
            </span>
            <button
                type="button"
                role="switch"
                aria-checked={isOn}
                aria-label={label}
                onClick={onToggle}
                className={cn(
                    'inline-flex min-h-10 min-w-14 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] px-3 text-sm font-semibold',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                    isOn ? 'border-ink bg-ink text-page' : 'border-muted/45 text-muted',
                )}
            >
                {isOn ? 'On' : 'Off'}
            </button>
        </div>
    );
}

type SetOnSheetProps = {
    jamId: number;
    set: SheetSet;
    /** Whether the jam as a whole is taking names, so the set only flags a difference. */
    isJamTakingNames?: boolean;
    /** Where the set stands tonight, on the jam's day. */
    tonight?: SetTonight;

    /** The jam's host or an admin has opened the cog on someone else's set. */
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
    /**
     * Page: whether Options is open and which row, kept by the page so they stay as they are when
     * a change moves the set (scheduling, unscheduling) and the page draws it afresh.
     */
    optionsState?: SetOptionsState;
    /** Page: the set was deleted here, so leave its page; and Undo brought it back. */
    onDeleted?: () => void;
    onRestored?: () => void;

    /** The set's songs (SetSongRow items). */
    children: ReactNode;
};

/**
 * A set, on a jam's sheet (`card`: who plays what) or on its own page (`page`). On its page the
 * people running it add songs, and under the cog (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/JrJg2t5UEzLRdpyCDCzhnK) change its name and description, sign-ups,
 * song order, who runs it, where it's scheduled, or delete it, all with Undo. A change keeps the
 * cog and its open row as they are.
 */
export function SetOnSheet({
    jamId,
    set,
    isJamTakingNames = true,
    tonight,
    isEditing = false,
    onEditingChange = () => {},
    note,
    layout = 'card',
    status,
    where,
    openLink,
    scheduleChoices,
    optionsState,
    onDeleted,
    onRestored,
    children,
}: SetOnSheetProps) {
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(jamId, tell);
    const [isAddingHelper, setIsAddingHelper] = useState(false);
    const [isRemovingHelper, setIsRemovingHelper] = useState(false);
    const [isHandingOver, setIsHandingOver] = useState(false);
    // The set's own controls fold into a cog until asked for (agreed 2026-12-23); one row open at a
    // time, and a change keeps both open, so several changes can be made in a row.
    const localShowing = useState(false);
    const localRow = useState<OptionRowName | null>(null);
    const [isShowingOptions, setIsShowingOptions] = optionsState?.showing ?? localShowing;
    const [openRow, setOpenRow] = optionsState?.row ?? localRow;
    const isPage = layout === 'page';
    // The song order when its row opened, for Undo.
    const orderAtOpen = useRef<number[]>([]);
    const { abilities } = set;
    const notPlayedAfterAll = useNotPlayedAfterAll(jamId);
    const live = useLiveSheet();
    const isBusy = isEditing || isShowingOptions || isAddingHelper || isRemovingHelper || isHandingOver;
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
        (set.edit_as !== null ||
            abilities.manage ||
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

        void write({ kind: 'update', setId: set.id, changes: { is_taking_names: !wasTaking } });
        offerUndo({
            message: wasTaking ? `Closed sign-ups on ${set.name}` : `Sign-ups open again on ${set.name}`,
            onUndo: () => void write({ kind: 'update', setId: set.id, changes: { is_taking_names: wasTaking } }),
        });
    };

    const toggleFeatured = () => {
        const wasFeatured = set.is_featured;

        void write({ kind: 'update', setId: set.id, changes: { is_featured: !wasFeatured } });
        offerUndo({
            message: wasFeatured ? `Stopped featuring ${set.name}` : `Featured ${set.name}`,
            onUndo: () => void write({ kind: 'update', setId: set.id, changes: { is_featured: wasFeatured } }),
        });
    };

    const rename = (name: string) => {
        const before = set.name;

        void write({ kind: 'update', setId: set.id, changes: { name } });
        offerUndo({ message: `Renamed ${before} to ${name}`, onUndo: () => void write({ kind: 'update', setId: set.id, changes: { name: before } }) });
    };

    const describe = (description: string | null) => {
        const before = set.description;

        void write({ kind: 'update', setId: set.id, changes: { description } });
        offerUndo({
            message: description === null ? `Removed the description of ${set.name}` : `Saved the description of ${set.name}`,
            onUndo: () => void write({ kind: 'update', setId: set.id, changes: { description: before } }),
        });
    };

    // From its page, deleting a set leaves the page; Undo brings it back and opens it again.
    const deleteSet = () => {
        setIsShowingOptions(false);
        setOpenRow(null);
        onDeleted?.();
        void write({ kind: 'rub-out-set', setId: set.id });
        offerUndo({ message: `Deleted ${set.name}`, onUndo: () => void write({ kind: 'restore-set', setId: set.id }).then(() => onRestored?.()) });
    };

    const options = isShowingOptions ? (
        <div role="group" aria-label={`${set.name} options`} className="line-open border-t border-dashed border-rule">
            {abilities.manage ? (
                <OptionRow
                    label={abilities.rename ? 'Name and description' : 'Description'}
                    detail={
                        openRow === 'text'
                            ? 'Saved when you leave a box'
                            : [abilities.rename ? set.name : null, set.description ?? 'No description yet'].filter(Boolean).join(' · ')
                    }
                    isOpen={openRow === 'text'}
                    onClick={() => toggleRow('text')}
                >
                    {abilities.rename ? <NameField set={set} onRename={rename} /> : null}
                    <DescriptionField set={set} onSave={describe} />
                </OptionRow>
            ) : null}
            {abilities.manage && !set.is_planned ? (
                <SwitchRow
                    label="Sign-ups"
                    detail={set.is_taking_names_on_set ? 'Anyone can put their name down' : 'Only the people running it can put names down'}
                    isOn={set.is_taking_names_on_set}
                    onToggle={toggleSignUps}
                />
            ) : null}
            {abilities.feature ? (
                <SwitchRow label="Featured" detail="Shows first on the jam, with a gold edge" isOn={set.is_featured} onToggle={toggleFeatured} />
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
            {canResetPlayed ? (
                <OptionRow label="Played" detail="Put it back as not played" isOpen={openRow === 'played'} onClick={() => toggleRow('played')}>
                    <Line label="" className="border-t-0 pt-0 [&>span:first-child]:sr-only">
                        <LineButton isQuiet onClick={() => notPlayedAfterAll(set)}>
                            Not played after all
                        </LineButton>
                    </Line>
                </OptionRow>
            ) : null}
            {abilities.manage ? (
                <div className="flex justify-end border-t border-rule pt-1">
                    <button type="button" onClick={deleteSet} className={cn(textButton, 'min-h-10 text-[13px] font-normal text-muted')}>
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
            organiser={set.owner.name}
            isYours={set.owner.kind === 'you'}
            isFeatured={set.is_featured}
            collaborators={collaborators}
            isTakingNames={set.is_taking_names}
            isJamTakingNames={isJamTakingNames}
            footer={footer}
            badge={tonight ? <TonightBadge tonight={tonight} /> : undefined}
            freeParts={freePartsOf(set)}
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
                        aria-label="Set options"
                        aria-expanded={isShowingOptions}
                        className={cn(
                            '-my-2 -mr-2.5 inline-flex size-11 flex-none items-center justify-center rounded-[4px] focus-visible:outline-2 focus-visible:outline-ink',
                            isShowingOptions ? 'bg-ink/8 text-ink' : 'text-muted',
                        )}
                        onClick={() => {
                            const willShow = !isShowingOptions;

                            setIsShowingOptions(willShow);
                            setOpenRow(null);

                            // For the jam's host or an admin, the cog is the way into editing someone else's set.
                            if (set.edit_as !== null) {
                                onEditingChange(willShow);
                            }
                        }}
                    >
                        <Cog6ToothIcon className="size-[22px]" aria-hidden="true" />
                    </button>
                ) : undefined
            }
            description={set.description ? <p className="mt-1.5 text-sm leading-snug whitespace-pre-line">{set.description}</p> : undefined}
            options={options}
            editingBar={
                set.edit_as !== null && isEditing ? (
                    <p className="-mx-4 -mt-3 mb-2.5 flex items-center gap-1.5 rounded-t-[4px] bg-action-soft px-4 py-1.5 text-xs font-semibold text-action-ink">
                        <ShieldIcon />
                        <span>Editing as {set.edit_as}</span>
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

export type OptionRowName = 'text' | 'place' | 'order' | 'runby' | 'played';

/** Whether a set's Options is open and which row, when the page keeps them. */
export type SetOptionsState = {
    showing: [boolean, (isShowing: boolean) => void];
    row: [OptionRowName | null, (row: OptionRowName | null) => void];
};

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
