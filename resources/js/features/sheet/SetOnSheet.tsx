import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PersonChip } from '@/components/PersonChip';
import { SetCard } from '@/components/SetCard';
import { ShieldIcon } from '@/components/ShieldIcon';
import { StatusBadge } from '@/components/StatusBadge';
import { useUndo } from '@/components/UndoToast';
import { useMoveSet } from '@/features/sets/queries';
import { cn } from '@/lib/cn';
import { sheetKeys, type JamSheet, type SheetSet } from './queries';
import { freePartsOf } from './freeParts';
import { sameSongNote } from './sameSong';
import { useSetWrite, type SetWrite } from './setQueries';
import { AddHelperLine, AddSongLine, Line, LineButton } from './SetLines';
import { ordinal, type SetTonight } from './tonight';
import { useNotPlayedAfterAll } from './tonightQueries';

const textButton = 'min-h-11 text-sm font-semibold underline decoration-muted/45 underline-offset-4 focus-visible:outline-2 focus-visible:outline-ink';

/** The set's name: a line to write on for its owner, saved when they leave it. */
function SetName({ set, isNew, onRename }: { set: SheetSet; isNew: boolean; onRename: (name: string) => void }) {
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

    return (
        <h2 className="font-display text-lg leading-tight font-bold">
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
                className="w-full border-0 border-b-[1.5px] border-dashed border-muted/45 bg-transparent p-0 font-display text-lg font-bold text-ink focus-visible:border-you-ink focus-visible:outline-none"
            />
        </h2>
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

    /** The set's songs (SetSongRow items). */
    children: ReactNode;
};

/**
 * A set on a jam's sheet. For the people running it, the name can be written over (owner), helpers
 * added or taken off (owner), songs added, and under "Set options" sign-ups closed and the set rubbed out, all with Undo.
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
    children,
}: SetOnSheetProps) {
    const { offerUndo, tell } = useUndo();
    const setWrite = useSetWrite(jamId, tell);
    const [isAddingHelper, setIsAddingHelper] = useState(false);
    // The set's own controls fold into one quiet line until asked for (agreed 2026-12-20).
    const [isShowingOptions, setIsShowingOptions] = useState(false);
    const { abilities } = set;
    const notPlayedAfterAll = useNotPlayedAfterAll(jamId);
    const moveSet = useMoveSet(tell);
    const queryClient = useQueryClient();
    const sheet = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId));
    const noteFor = (song: { id: number }) => sameSongNote(sheet, song.id, set.id);
    // On the day this lives in the running order; afterwards admins put the record straight here.
    const canResetPlayed = !tonight && abilities.reset_played && set.songs.some((song) => song.played_at !== null || song.is_skipped);

    const write = (change: SetWrite) => setWrite.mutateAsync(change).catch(() => null);

    const helpers =
        set.helpers.length > 0
            ? set.helpers.map((helper) =>
                  abilities.manage_helpers ? (
                      <button
                          key={helper.id}
                          type="button"
                          aria-label={`Take ${helper.name} off helping`}
                          onClick={() => {
                              void write({ kind: 'remove-helper', setId: set.id, personId: helper.id });
                              offerUndo({
                                  message: `Took ${helper.name} off ${set.name}`,
                                  onUndo: () => void write({ kind: 'add-helper', setId: set.id, personId: helper.id }),
                              });
                          }}
                          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      >
                          <PersonChip kind={helper.kind} name={helper.name} />
                      </button>
                  ) : (
                      <PersonChip key={helper.id} kind={helper.kind} name={helper.name} />
                  ),
              )
            : null;

    const footer =
        abilities.manage || abilities.leave || canResetPlayed ? (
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
                {isAddingHelper ? (
                    <AddHelperLine
                        exclude={[set.owner.id, ...set.helpers.map((helper) => helper.id)]}
                        onClose={() => setIsAddingHelper(false)}
                        onAdd={(person) => {
                            void write({ kind: 'add-helper', setId: set.id, personId: person.id });
                            offerUndo({
                                message: `${person.name}'s helping run ${set.name}`,
                                onUndo: () => void write({ kind: 'remove-helper', setId: set.id, personId: person.id }),
                            });
                        }}
                    />
                ) : null}
                {isShowingOptions ? (
                    <Line label={`${set.name} options`} className="mt-1">
                        {abilities.manage_helpers && !isAddingHelper ? (
                            <LineButton
                                onClick={() => {
                                    setIsAddingHelper(true);
                                    setIsShowingOptions(false);
                                }}
                            >
                                + Run it with someone
                            </LineButton>
                        ) : null}
                        {abilities.manage && !set.is_planned ? (
                            <LineButton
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
                        {canResetPlayed ? (
                            <LineButton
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
                                onClick={() => {
                                    const move = { setId: set.id, fromJamId: jamId, toJamId: null };

                                    void moveSet
                                        .mutateAsync(move)
                                        .then(() =>
                                            offerUndo({
                                                message: `Took ${set.name} off the jam · it's planned`,
                                                onUndo: () => moveSet.mutate({ setId: set.id, fromJamId: null, toJamId: jamId }),
                                            }),
                                        )
                                        .catch(() => null);
                                }}
                            >
                                Take it off the jam
                            </LineButton>
                        ) : null}
                        {abilities.leave ? (
                            <LineButton
                                onClick={() => {
                                    const you = set.helpers.find((helper) => helper.kind === 'you');

                                    if (you) {
                                        void write({ kind: 'remove-helper', setId: set.id, personId: you.id });
                                        tell(`You're no longer helping run ${set.name}`);
                                    }
                                }}
                            >
                                Leave this set
                            </LineButton>
                        ) : null}
                        {abilities.manage ? (
                            <LineButton
                                tone="problem"
                                onClick={() => {
                                    void write({ kind: 'rub-out-set', setId: set.id });
                                    offerUndo({ message: `Rubbed out ${set.name}`, onUndo: () => void write({ kind: 'restore-set', setId: set.id }) });
                                }}
                            >
                                Rub out this set
                            </LineButton>
                        ) : null}
                        <LineButton onClick={() => setIsShowingOptions(false)}>Close</LineButton>
                    </Line>
                ) : (
                    <div className="mt-1">
                        <button type="button" aria-expanded={false} className={cn(textButton, 'text-muted')} onClick={() => setIsShowingOptions(true)}>
                            Set options <span aria-hidden="true">▾</span>
                        </button>
                    </div>
                )}
            </div>
        ) : null;

    return (
        <SetCard
            title={set.name}
            heading={
                abilities.rename ? (
                    <SetName set={set} isNew={isNew} onRename={(name) => void write({ kind: 'update', setId: set.id, changes: { name } })} />
                ) : undefined
            }
            organiser={set.owner.name}
            isYours={set.owner.kind === 'you'}
            helpers={helpers}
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
            note={note}
            editingBar={
                set.edit_as !== null && isEditing ? (
                    <p className="-mx-4 -mt-3 mb-2.5 flex items-center gap-1.5 rounded-t-[4px] bg-action-soft px-4 py-1 text-xs font-semibold text-action-ink">
                        <ShieldIcon />
                        <span>
                            Editing as {set.edit_as} · {set.owner.name.split(' ')[0]} gets a notice
                        </span>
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
