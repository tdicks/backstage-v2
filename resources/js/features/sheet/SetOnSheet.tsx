import { Cog6ToothIcon } from '@heroicons/react/24/outline';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SetCard } from '@/components/SetCard';
import { ShieldIcon } from '@/components/ShieldIcon';
import { dots, StatusDot, type Status } from '@/lib/status';
import { rowList } from '@/components/Row';
import { fieldClass, labelClass, OptionRow, SavePair, SwitchRow } from '@/components/OptionRows';
import { useUndo } from '@/components/UndoToast';
import { useMoveSet } from '@/features/sets/queries';
import { FiveMinuteTime, roundToFiveMinutes } from '@/components/FiveMinuteTime';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';
import { listInWords } from '@/lib/words';
import { jamsQueryOptions, sheetKeys, type JamSheet, type SheetSet } from './queries';
import { freePartsOf } from './freeParts';
import { useLiveSheet } from './liveSheet';
import { ReorderSongs } from './ReorderSongs';
import { sameSongNote } from './sameSong';
import { useSetWrite, type SetWrite } from './setQueries';
import { AddHelperLine, AddSongLine, HandOverLine } from './SetLines';
import { ToolWord } from '@/components/ToolWord';
import { filledButton, plainButton } from '@/components/buttons';
import { ordinal, placeInWords, seesEstimates, seesRunningOrder, timingsBySet, type SetTiming, type SetTonight } from './tonight';
import { Tray, TrayRow, TrayRows } from './Tray';
import { useNotPlayedAfterAll, useTonight } from './tonightQueries';

const textButton = 'min-h-11 text-body font-semibold underline decoration-muted/45 underline-offset-4 focus-visible:outline-2 focus-visible:outline-ink';

/** What's typed in "Name and description" and not saved yet; kept while the row or the cog is closed. */
export type TextDraft = { name: string; description: string };

/**
 * The set's name (owner, host, admin; max 80) and what it's about (the people running it; max 200),
 * saved together with Save, or put back with Cancel (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/VoQvSpmUSutXTr2hwW93r6). If someone else saves them while you're
 * typing, you choose: keep yours (Save then writes over theirs) or use theirs.
 */
function TextForm({
    set,
    canRename,
    draft,
    onDraftChange,
    onSave,
    onCancel,
}: {
    set: SheetSet;
    canRename: boolean;
    draft: TextDraft | null;
    onDraftChange: (draft: TextDraft | null) => void;
    onSave: (changes: { name?: string; description?: string | null }) => void;
    onCancel: () => void;
}) {
    const { lastChangedBy } = useLiveSheet();
    const saved: TextDraft = { name: set.name, description: set.description ?? '' };
    const shown = draft ?? saved;
    // What was saved when typing started, to tell when someone else saves underneath it.
    const base = useRef<TextDraft>(saved);
    const [theirsBy, setTheirsBy] = useState<string | null>(null);

    useEffect(() => {
        if (draft === null) {
            base.current = { name: set.name, description: set.description ?? '' };
        } else if (set.name !== base.current.name || (set.description ?? '') !== base.current.description) {
            base.current = { name: set.name, description: set.description ?? '' };
            setTheirsBy(lastChangedBy() ?? 'Someone');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [set.name, set.description]);

    const name = shown.name.trim();
    const description = shown.description.trim();
    const changes = {
        ...(canRename && name !== '' && name !== set.name ? { name } : {}),
        ...(description !== (set.description ?? '') ? { description: description === '' ? null : description } : {}),
    };
    const hasChanges = Object.keys(changes).length > 0;
    const change = (next: Partial<TextDraft>) => onDraftChange({ ...shown, ...next });

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();

                if (hasChanges) {
                    setTheirsBy(null);
                    onSave(changes);
                }
            }}
        >
            {canRename ? (
                <label className="block">
                    <span className={labelClass}>Name</span>
                    <input
                        name="name"
                        value={shown.name}
                        maxLength={80}
                        onChange={(event) => change({ name: event.target.value })}
                        className={cn(fieldClass, 'min-h-11')}
                    />
                </label>
            ) : null}
            <label className="block">
                <span className={labelClass}>Description</span>
                <textarea
                    name="description"
                    value={shown.description}
                    rows={3}
                    maxLength={200}
                    placeholder="What's this set about?"
                    onChange={(event) => change({ description: event.target.value })}
                    className={cn(fieldClass, 'min-h-20 resize-y placeholder:text-muted/70')}
                />
            </label>
            <p className="mt-1 text-right text-detail text-muted" aria-live="polite">
                {200 - shown.description.length} left
            </p>
            {theirsBy !== null ? (
                <div role="status" className="mt-1 text-body">
                    <p className="text-muted">{theirsBy} just saved a change to this.</p>
                    <div className="flex gap-4">
                        <button type="button" onClick={() => setTheirsBy(null)} className="min-h-11 font-semibold text-ink underline-offset-2 hover:underline">
                            Keep yours
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setTheirsBy(null);
                                onDraftChange(null);
                            }}
                            className="min-h-11 font-semibold text-action-ink underline-offset-2 hover:underline"
                        >
                            {theirsBy === 'Someone' ? 'Use theirs' : `Use ${theirsBy}’s`}
                        </button>
                    </div>
                </div>
            ) : null}
            <SavePair canSave={hasChanges} onCancel={onCancel} />
        </form>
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
    /**
     * Card: the cog for the jam's host or an admin on someone else's open set, which turns on
     * choosing who plays and nothing else (agreed 2026-12-24, mock-up
     * https://claude.ai/artifact/MqXrzk8rcjPHW6GvFYuQyi). Manage set › is there for the rest.
     */
    onEditingChange?: (isEditing: boolean) => void;

    /** Between the header and the songs, e.g. who can see a planned set. */
    note?: ReactNode;

    /** On the jam's sheet (`card`) or on the set's own page (`page`): see SetCard. */
    layout?: 'card' | 'page';
    /** Card: the name's heading level (see SetCard). */
    level?: 2 | 3;
    /** Page: beside the name. */
    status?: ReactNode;
    /** Page: right of the name (the tips question mark). */
    titleAside?: ReactNode;
    /** Page: under the name (intro tips). */
    tips?: ReactNode;
    /** Page: where the set sits, first in its box. */
    where?: ReactNode;
    /** Card: "Manage set ›" or "View set ›", above the songs once it's open. */
    openLink?: ReactNode;
    /** Card: whether its songs show, and what tapping its name does (see SetCard). */
    isOpen?: boolean;
    onToggle?: () => void;
    /** Page, planned set: what "Which jam is this set for?" opens, i.e. the jams to schedule it on. */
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
    onEditingChange,
    note,
    layout = 'card',
    level,
    status,
    titleAside,
    tips,
    where,
    openLink,
    isOpen,
    onToggle,
    scheduleChoices,
    optionsState,
    onDeleted,
    onRestored,
    children,
}: SetOnSheetProps) {
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(jamId, tell);
    // One collaborator tool open at a time; tapping its word again closes it.
    const [helperTool, setHelperTool] = useState<'add' | 'remove' | 'hand-over' | null>(null);
    const isAddingHelper = helperTool === 'add';
    const isRemovingHelper = helperTool === 'remove';
    const isHandingOver = helperTool === 'hand-over';
    const toggleHelperTool = (tool: 'add' | 'remove' | 'hand-over') => setHelperTool(helperTool === tool ? null : tool);
    // The set's own controls fold into a cog until asked for (agreed 2026-12-23); one row open at a
    // time, and a change keeps both open, so several changes can be made in a row.
    const localShowing = useState(false);
    const localRow = useState<OptionRowName | null>(null);
    const [isShowingOptions, setIsShowingOptions] = optionsState?.showing ?? localShowing;
    const [openRow, setOpenRow] = optionsState?.row ?? localRow;
    const isPage = layout === 'page';
    const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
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
    // On the day this lives in the running order; otherwise the host and admins put the record
    // straight here. The set's own mark counts too: Finished or Skip can mark it with no song ticked.
    const canResetPlayed = !tonight && abilities.reset_played && (set.mark !== null || set.songs.some((song) => song.played_at !== null || song.is_skipped));

    const write = (change: SetWrite) => setWrite.mutateAsync(change).catch(() => null);

    const collaborators = set.helpers.map((helper) => ({
        id: helper.id,
        name: helper.name,
        isYou: helper.kind === 'you',
        personId: helper.kind === 'former' ? undefined : helper.id,
    }));

    // On someone else's set the jam's host or an admin gets the cog once they tap Edit at the top of the
    // page (agreed 2026-12-24); it's the set's settings, not the way into editing.
    const hasStarted =
        set.songs.some((song) => song.played_at !== null || song.is_skipped) ||
        sheet?.tonight?.sets.some((each) => each.set_id === set.id && each.state === 'played') === true;
    const hasOptions =
        isPage &&
        (set.edit_as === null || isEditing) &&
        (set.edit_as !== null ||
            abilities.manage ||
            abilities.leave ||
            abilities.manage_helpers ||
            abilities.take_off_jam ||
            abilities.feature ||
            abilities.aim ||
            abilities.look_for_performers ||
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
    // Places are the host's and admins' (user decision 2027-01-01).
    const place = sheet && seesRunningOrder(sheet) ? sheet.sets.findIndex((candidate) => candidate.id === set.id) + 1 : 0;
    const runners = [set.owner, ...set.helpers].map((person) => (person.kind === 'you' ? 'you' : person.name));

    const addHelper = isAddingHelper ? (
        <AddHelperLine
            setName={set.name}
            exclude={[set.owner.id, ...set.helpers.map((helper) => helper.id)]}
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
        <Tray label="Remove which collaborator?" pointAt="opener" className="mt-0 mb-2">
            <TrayRows>
                {set.helpers.map((helper) => (
                    <TrayRow
                        key={helper.id}
                        mark="−"
                        tone="problem"
                        label={`Remove ${helper.name}`}
                        title={helper.name}
                        detail="Can’t edit the set any more"
                        onClick={() => {
                            setHelperTool(null);
                            void write({ kind: 'remove-helper', setId: set.id, personId: helper.id });
                            offerUndo({
                                message: `Removed ${helper.name} from ${set.name}`,
                                onUndo: () => void write({ kind: 'add-helper', setId: set.id, personId: helper.id }),
                            });
                        }}
                    />
                ))}
            </TrayRows>
        </Tray>
    ) : null;

    const handOver = isHandingOver ? (
        <HandOverLine
            setName={set.name}
            owner={set.owner}
            collaborators={set.helpers}
            onHandOver={(person) => {
                const previous = set.owner;
                const wasCollaborator = set.helpers.some((helper) => helper.id === person.id);

                setHelperTool(null);
                void write({ kind: 'hand-over', setId: set.id, personId: person.id });
                offerUndo({
                    message: `${person.name} runs ${set.name} now`,
                    onUndo: () => void write({ kind: 'hand-over', setId: set.id, personId: previous.id, previousOwnerStays: wasCollaborator, undo: true }),
                });
            }}
        />
    ) : null;

    // Straight onto another jam coming up (user decision 2027-01-02), listed once the row is open.
    const isChoosingJam = openRow === 'place' && !set.is_planned && abilities.take_off_jam;
    const { data: jams } = useQuery({ ...jamsQueryOptions(), enabled: isChoosingJam });
    const otherJams = (jams?.jams ?? []).filter((jam) => jam.status === 'upcoming' && jam.id !== jamId).sort((a, b) => a.starts_on.localeCompare(b.starts_on));

    const moveTo = (jam: { id: number; name: string }) =>
        void moveSet
            .mutateAsync({ setId: set.id, fromJamId: jamId, toJamId: jam.id })
            .then(() =>
                offerUndo({ message: `Moved ${set.name} to ${jam.name}`, onUndo: () => moveSet.mutate({ setId: set.id, fromJamId: jam.id, toJamId: jamId }) }),
            )
            .catch(() => null);

    const unschedule = () => {
        const move = { setId: set.id, fromJamId: jamId, toJamId: null };

        void moveSet
            .mutateAsync(move)
            .then(() => offerUndo({ message: `Unscheduled ${set.name}`, onUndo: () => moveSet.mutate({ setId: set.id, fromJamId: null, toJamId: jamId }) }))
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

    const night = useTonight(set.jam_id ?? 0, tell);

    // On the set's page its sheet is a stand-in, so it's fetched again to show the aim.
    const aimAt = (aimedAt: string | null, isUndo = false) =>
        night
            .mutateAsync({ kind: 'aim', setId: set.id, aimedAt })
            .then(() => void queryClient.invalidateQueries({ queryKey: sheetKeys.jam(jamId) }))
            .then(() => {
                if (!isUndo) {
                    const before = set.aimed_at;
                    setOpenRow(null);
                    offerUndo({ message: aimedAt ? `Aimed ${set.name} at ${aimedAt}` : `Stopped aiming ${set.name}`, onUndo: () => void aimAt(before, true) });
                }
            })
            .catch(() => null);

    // Look for performers (agreed 2026-12-26, mock-up https://claude.ai/artifact/AbGjiiuRRwUAw3wVNxoMSw).
    const toggleLooking = () => {
        const wasLooking = set.is_looking_for_performers;
        const wasTaking = set.is_taking_names_on_set;

        setOpenRow(null);
        void write({ kind: 'update', setId: set.id, changes: { is_looking_for_performers: !wasLooking } });
        offerUndo({
            message: wasLooking ? `${set.name} is just yours again` : `${set.name} is looking for performers`,
            // Starting to look also opens its sign-ups, so Undo puts those back too.
            onUndo: () =>
                void write({
                    kind: 'update',
                    setId: set.id,
                    changes: wasLooking ? { is_looking_for_performers: true } : { is_looking_for_performers: false, is_taking_names: wasTaking },
                }),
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

    const saveText = (changes: { name?: string; description?: string | null }) => {
        const before = { name: set.name, description: set.description };
        const undoChanges = {
            ...(changes.name !== undefined ? { name: before.name } : {}),
            ...(changes.description !== undefined ? { description: before.description } : {}),
        };

        setTextDraft(null);
        setOpenRow(null);
        void write({ kind: 'update', setId: set.id, changes });
        offerUndo({ message: `Saved ${changes.name ?? set.name}`, onUndo: () => void write({ kind: 'update', setId: set.id, changes: undoChanges }) });
    };

    // From its page, deleting a set leaves the page; Undo brings it back and opens it again.
    const deleteSet = () => {
        setIsShowingOptions(false);
        setOpenRow(null);
        onDeleted?.();
        void write({ kind: 'rub-out-set', setId: set.id });
        offerUndo({ message: `Deleted ${set.name}`, onUndo: () => void write({ kind: 'restore-set', setId: set.id }).then(() => onRestored?.()) });
    };

    /** A setting's heading never changes, only its value (agreed 2026-12-27). */
    const whichJam = 'Which jam is this set for?';

    const options = isShowingOptions ? (
        <div role="group" aria-label={`${set.name} options`} className={cn('line-open border-t border-dashed border-rule', rowList)}>
            {abilities.manage ? (
                <OptionRow
                    label={abilities.rename ? 'Name and description' : 'Description'}
                    detail={
                        textDraft !== null
                            ? 'Not saved yet'
                            : [abilities.rename ? set.name : null, set.description ?? 'No description'].filter(Boolean).join(' · ')
                    }
                    isOpen={openRow === 'text'}
                    onClick={() => toggleRow('text')}
                >
                    <TextForm
                        set={set}
                        canRename={abilities.rename}
                        draft={textDraft}
                        onDraftChange={setTextDraft}
                        onSave={saveText}
                        onCancel={() => {
                            setTextDraft(null);
                            setOpenRow(null);
                        }}
                    />
                </OptionRow>
            ) : null}
            {abilities.manage && !set.is_planned ? (
                <SwitchRow
                    label="Sign-ups"
                    detail={set.is_taking_names_on_set ? 'Open' : 'Closed'}
                    isOn={set.is_taking_names_on_set}
                    onToggle={toggleSignUps}
                />
            ) : null}
            {abilities.feature ? (
                <SwitchRow label="Featured" detail={set.is_featured ? 'Shown first' : 'No'} isOn={set.is_featured} onToggle={toggleFeatured} />
            ) : null}
            {abilities.aim ? (
                <OptionRow label="Aimed time" detail={set.aimed_at ?? 'None'} isOpen={openRow === 'aim'} onClick={() => toggleRow('aim')}>
                    <AimForm aimedAt={set.aimed_at} onSave={(aimedAt) => void aimAt(aimedAt)} onCancel={() => setOpenRow(null)} />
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
                    <div className="-mt-2 flex flex-wrap gap-x-4">
                        {abilities.manage_helpers ? (
                            <ToolWord isExpanded={isAddingHelper} onClick={() => toggleHelperTool('add')}>
                                + Add a collaborator
                            </ToolWord>
                        ) : null}
                        {abilities.manage_helpers && set.helpers.length > 0 ? (
                            <ToolWord isExpanded={isRemovingHelper} onClick={() => toggleHelperTool('remove')}>
                                − Remove a collaborator
                            </ToolWord>
                        ) : null}
                        {abilities.hand_over ? (
                            <ToolWord isExpanded={isHandingOver} onClick={() => toggleHelperTool('hand-over')}>
                                Hand over to…
                            </ToolWord>
                        ) : null}
                        {abilities.leave ? (
                            <ToolWord
                                onClick={() => {
                                    const you = set.helpers.find((helper) => helper.kind === 'you');

                                    if (you) {
                                        void write({ kind: 'remove-helper', setId: set.id, personId: you.id });
                                        tell(`You're no longer a collaborator on ${set.name}`);
                                    }
                                }}
                            >
                                Stop collaborating
                            </ToolWord>
                        ) : null}
                    </div>
                    {addHelper ?? removeHelper ?? handOver}
                </OptionRow>
            ) : null}
            {set.is_planned && scheduleChoices ? (
                <OptionRow label={whichJam} detail="Not scheduled yet" isOpen={openRow === 'place'} onClick={() => toggleRow('place')}>
                    {scheduleChoices}
                </OptionRow>
            ) : null}
            {set.is_planned && abilities.look_for_performers ? (
                <OptionRow
                    label="Who can see this set?"
                    detail={set.is_looking_for_performers ? 'Everyone · looking for performers' : 'Only the people on this set'}
                    isOpen={openRow === 'looking'}
                    onClick={() => toggleRow('looking')}
                >
                    {set.is_looking_for_performers ? (
                        <RowAction words="This set is on the Sets page for everyone. Names already on the set stay if you stop." onClick={toggleLooking}>
                            Stop looking
                        </RowAction>
                    ) : (
                        <div className="-mt-1 pb-2">
                            <p className="text-body">Shows this set on the Sets page so anyone can sign up for the open parts.</p>
                            <button type="button" onClick={toggleLooking} className={cn(filledButton, 'mt-2')}>
                                Look for performers
                            </button>
                        </div>
                    )}
                </OptionRow>
            ) : null}
            {!set.is_planned && abilities.take_off_jam ? (
                <OptionRow
                    label={whichJam}
                    detail={[sheet?.name ?? 'A jam', place > 0 ? `${ordinal(place)} up of ${sheet?.sets.length ?? place}` : null].filter(Boolean).join(' · ')}
                    isOpen={openRow === 'place'}
                    onClick={() => toggleRow('place')}
                >
                    {jams === undefined ? (
                        <p className="pb-2 text-body text-muted">Finding jams…</p>
                    ) : otherJams.length === 0 ? (
                        <p className="pb-2 text-body text-muted">No other jams coming up to move this set to.</p>
                    ) : (
                        <ul aria-label="Move to another jam" className="pb-2">
                            {otherJams.map((jam) => (
                                <li key={jam.id}>
                                    <button
                                        type="button"
                                        disabled={moveSet.isPending}
                                        onClick={() => moveTo(jam)}
                                        aria-label={`Move to ${jam.name}, ${jamDate(jam.starts_on)}`}
                                        className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-body focus-visible:outline-2 focus-visible:outline-ink"
                                    >
                                        <span className="min-w-0">
                                            {jamDate(jam.starts_on)} · {jam.name}
                                        </span>
                                        <span className="flex-none font-semibold text-action-ink">Move here</span>
                                    </button>
                                </li>
                            ))}
                            <li className="pt-1 text-detail text-muted">Names on parts move with the set, to the end of that jam’s sheet.</li>
                        </ul>
                    )}
                    <RowAction words={`Take this set off ${sheet?.name ?? 'the jam'}? The songs and names stay.`} onClick={unschedule}>
                        Unschedule
                    </RowAction>
                </OptionRow>
            ) : null}
            {!set.is_planned && !abilities.take_off_jam && (abilities.manage || set.edit_as !== null) && hasStarted ? (
                // Rather than the row vanishing, say why it can't come off (agreed 2026-12-24).
                <OptionRow
                    label={whichJam}
                    detail={`${sheet?.name ?? 'A jam'} · stays on, songs played`}
                    isOpen={openRow === 'place'}
                    onClick={() => toggleRow('place')}
                >
                    <p className="text-body text-muted">Once anything on a set has been played or skipped, the set stays on its jam.</p>
                </OptionRow>
            ) : null}
            {canResetPlayed ? (
                <OptionRow label="Played" detail={set.mark === 'skipped' ? 'Skipped' : 'Yes'} isOpen={openRow === 'played'} onClick={() => toggleRow('played')}>
                    <RowAction words="Undo ticking off its songs." onClick={() => notPlayedAfterAll(set)}>
                        Not played
                    </RowAction>
                </OptionRow>
            ) : null}
            {abilities.manage ? (
                <div className="flex justify-end pt-1">
                    <button type="button" onClick={deleteSet} className={cn(textButton, 'text-detail font-normal text-muted')}>
                        Delete set
                    </button>
                </div>
            ) : null}
        </div>
    ) : null;

    return (
        <SetCard
            layout={layout}
            level={level}
            status={status}
            titleAside={titleAside}
            tips={tips}
            where={where}
            openLink={openLink}
            isOpen={isOpen}
            onToggle={onToggle}
            songCount={set.songs.length}
            yourSongCount={set.songs.filter((song) => song.slots.some((slot) => slot.person?.kind === 'you')).length}
            title={set.name}
            organiser={set.owner.name}
            organiserId={set.owner.kind === 'former' ? undefined : set.owner.id}
            linkFrom={layout === 'page' ? set.name : (sheet?.name ?? set.name)}
            isYours={set.owner.kind === 'you'}
            isFeatured={set.is_featured}
            collaborators={collaborators}
            isTakingNames={set.is_taking_names}
            isJamTakingNames={isJamTakingNames}
            footer={footer}
            badge={
                tonight ? (
                    <TonightBadge
                        tonight={tonight}
                        timing={sheet && seesEstimates(sheet) ? timingsBySet(sheet).get(set.id) : undefined}
                        isStarted={sheet?.status === 'in_session'}
                        aimedAt={set.aimed_at}
                        seesOrder={sheet ? seesRunningOrder(sheet) : false}
                    />
                ) : undefined
            }
            freeParts={freePartsOf(set)}
            note={
                othersEditing.length > 0 || note ? (
                    <>
                        {othersEditing.length > 0 ? (
                            <p className="mb-1 text-detail text-muted">
                                <span aria-hidden="true">✎ </span>
                                {listInWords(othersEditing)} {othersEditing.length === 1 ? 'is' : 'are'} editing this set{isBusy ? ' too' : ''}
                            </p>
                        ) : null}
                        {note}
                    </>
                ) : undefined
            }
            action={
                !isPage && onEditingChange && set.edit_as !== null && isOpen !== false ? (
                    <button
                        type="button"
                        aria-label={`Edit who plays on ${set.name} as ${set.edit_as}`}
                        aria-pressed={isEditing}
                        className={cn(
                            '-my-2 -mr-1 inline-flex size-11 flex-none items-center justify-center rounded-[4px] focus-visible:outline-2 focus-visible:outline-ink',
                            isEditing ? 'bg-ink/8 text-ink' : 'text-muted',
                        )}
                        onClick={() => onEditingChange(!isEditing)}
                    >
                        <Cog6ToothIcon className="size-[22px]" aria-hidden="true" />
                    </button>
                ) : undefined
            }
            runByAction={
                hasOptions ? (
                    <button
                        type="button"
                        aria-label="Set options"
                        aria-expanded={isShowingOptions}
                        className={cn(
                            '-my-2 -mr-3 inline-flex size-11 flex-none items-center justify-center rounded-[4px] focus-visible:outline-2 focus-visible:outline-ink',
                            isShowingOptions ? 'bg-ink/8 text-ink' : 'text-muted',
                        )}
                        onClick={() => {
                            const willShow = !isShowingOptions;

                            setIsShowingOptions(willShow);
                            setOpenRow(null);
                        }}
                    >
                        <Cog6ToothIcon className="size-[22px]" aria-hidden="true" />
                    </button>
                ) : undefined
            }
            description={set.description ? <p className="mt-2 text-body whitespace-pre-line">{set.description}</p> : undefined}
            options={options}
            editingBar={
                set.edit_as !== null && isEditing ? (
                    <p className="-mx-4 -mt-3 mb-3 flex items-center gap-2 rounded-t-[4px] bg-action-soft px-4 py-2 text-tag text-action-ink">
                        <ShieldIcon />
                        <span>{isPage ? `Editing ${set.owner.name}’s set as ${set.edit_as}` : `Editing as ${set.edit_as}`}</span>
                    </p>
                ) : undefined
            }
        >
            {children}
        </SetCard>
    );
}

/** "On now", "2nd up", "Played" or "Skipped" in a set's header, as a status (a dot and words). */
function TonightBadge({
    tonight,
    timing,
    isStarted,
    aimedAt,
    seesOrder,
}: {
    seesOrder: boolean;
    tonight: SetTonight;
    timing: SetTiming | undefined;
    isStarted: boolean;
    aimedAt: string | null;
}) {
    const status: Status | null =
        tonight.state === 'on_now'
            ? { label: 'On now', dot: dots.live, isLive: true }
            : tonight.state === 'played'
              ? { label: 'Played', dot: dots.quiet }
              : tonight.state === 'skipped'
                ? { label: 'Skipped', dot: dots.quiet }
                : tonight.place === null || !seesOrder
                  ? null
                  : { label: placeInWords(tonight.place, timing, isStarted, aimedAt), dot: dots.open };

    return status ? <StatusDot status={status} className="mt-1 text-muted" /> : null;
}

/**
 * Roughly when the set should go on (agreed 2026-12-24: any set, host or admin only), e.g. when its
 * people say they'll all be there by 9. Only an aim: the running order shows how far off it is.
 */
function AimForm({ aimedAt, onSave, onCancel }: { aimedAt: string | null; onSave: (aimedAt: string | null) => void; onCancel: () => void }) {
    const [time, setTime] = useState(roundToFiveMinutes(aimedAt ?? ''));

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                onSave(time === '' ? null : time);
            }}
        >
            <div>
                <span className={labelClass} aria-hidden="true">
                    Aim at
                </span>
                <FiveMinuteTime label="Aim at" value={time} onChange={setTime} selectClassName={cn(fieldClass, 'w-auto py-1.5')} />
            </div>
            <div className="flex items-center">
                {aimedAt !== null ? (
                    <button type="button" onClick={() => onSave(null)} className={cn(textButton, 'mt-3 text-detail font-normal text-muted')}>
                        Stop aiming
                    </button>
                ) : null}
                <SavePair canSave={time !== '' && time !== aimedAt} onCancel={onCancel} className="ml-auto" />
            </div>
        </form>
    );
}

export type OptionRowName = 'text' | 'place' | 'looking' | 'order' | 'runby' | 'played' | 'aim';

/** Whether a set's Options is open and which row, when the page keeps them. */
export type SetOptionsState = { showing: [boolean, (isShowing: boolean) => void]; row: [OptionRowName | null, (row: OptionRowName | null) => void] };

/** One action inside an open option row (agreed 2026-12-23): what it does, then a bold word at the right. It acts at once, with Undo. */
function RowAction({ words, children, onClick }: { words: string; children: ReactNode; onClick: () => void }) {
    return (
        <div className="-mt-1 flex items-center gap-3 pb-2">
            <p className="min-w-0 flex-1 text-body">{words}</p>
            <button type="button" onClick={onClick} className={cn(plainButton, 'flex-none px-1')}>
                {children}
            </button>
        </div>
    );
}
