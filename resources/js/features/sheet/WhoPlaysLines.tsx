import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { PersonChip } from '@/components/PersonChip';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import type { SheetSlot } from './queries';
import { field, Line, LineButton, match } from './SetLines';
import { peopleSearchOptions, type Member } from './setQueries';
import { quickPicksOptions, useWhoPlays, type WhoPlaysWrite } from './whoPlays';

type Choice = { person: Member; reason: string };

/** Writes a change and offers Undo; failures are told by the hook. */
function useChoose(jamId: number) {
    const { offerUndo, tell } = useUndo();
    const whoPlays = useWhoPlays(jamId, tell);
    const write = (change: WhoPlaysWrite) => whoPlays.mutateAsync(change).catch(() => null);

    /** Undo for putting someone on: whoever was on it goes back, or the part is free again. */
    const putBack = (slot: SheetSlot) => () =>
        void write(slot.person ? { kind: 'put-on', slotId: slot.id, personId: slot.person.id } : { kind: 'take-off', slotId: slot.id });

    return { write, offerUndo, putBack };
}

function PickRow({
    choice,
    isSelected,
    onSelect,
    onAsk,
    onPutOn,
}: {
    choice: Choice;
    isSelected: boolean;
    onSelect: () => void;
    /** Left out once the jam has finished: there's nobody to answer then. */
    onAsk?: () => void;
    onPutOn: () => void;
}) {
    const { person, reason } = choice;
    const isNotGoing = person.attendance === 'not_coming';

    return (
        <li className={cn('rounded-[3px] border bg-surface', isSelected ? 'border-others-ink' : 'border-line', isNotGoing && !isSelected && 'opacity-60')}>
            <button
                type="button"
                aria-expanded={isSelected}
                aria-label={`${person.name}, ${person.is_here ? 'here, ' : ''}${reason}`}
                onClick={onSelect}
                className="flex min-h-12 w-full items-center gap-2.5 px-2.5 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
                <PersonChip kind={person.kind} name={person.name} />
                <span className="text-xs leading-tight text-muted">{reason}</span>
                {person.is_here ? (
                    <span aria-hidden="true" className="ml-auto rounded-[3px] bg-others-soft px-1.5 text-[0.7rem] font-semibold text-others-ink">
                        Here
                    </span>
                ) : null}
            </button>
            {isSelected ? (
                <span className="flex flex-wrap gap-2 px-2.5 pb-2.5">
                    {onAsk ? <LineButton onClick={onAsk}>Ask {person.name}</LineButton> : null}
                    <LineButton onClick={onPutOn}>Put {person.name} on</LineButton>
                </span>
            ) : null}
        </li>
    );
}

function memberReason(person: Member): string {
    if (person.is_here) {
        return 'Member · Here';
    }

    if (person.attendance === 'coming') {
        return 'Member · Going';
    }

    return person.attendance === 'not_coming' ? 'Member · Not going' : 'Member';
}

type WhoPlaysLineProps = {
    jamId: number;
    slot: SheetSlot;
    songTitle: string;
    onClose: () => void;
    /** Shown first as "Me" when you can put your own name down. */
    onMe?: () => void;
    /** Whether members can be asked (they answer), or only put straight on: the set's `ask_to_play`. */
    canAsk?: boolean;
};

/**
 * "Who's playing bass?" on a set you run: Me, quick picks with a few words on why, then a name box
 * that finds members or writes a guest in. Tapping a member offers "Ask Jo" (they answer) or
 * "Put Jo on" (already agreed in person). Taking the part off the song is in the song's line, not here.
 */
export function WhoPlaysLine({ jamId, slot, songTitle, onClose, onMe, canAsk = true }: WhoPlaysLineProps) {
    const { write, offerUndo, putBack } = useChoose(jamId);
    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const inputId = useId();
    const part = slot.part.name.toLowerCase();
    const isSearching = search.trim().length >= 2;
    const { data: picks = [] } = useQuery(quickPicksOptions(slot.id));
    const { data: found = [] } = useQuery(peopleSearchOptions(search.trim(), jamId));
    const skip = new Set([slot.person?.id, ...slot.asks.map((ask) => ask.person.id)]);
    const choices: Choice[] = isSearching
        ? found.filter((person) => person.kind !== 'you' && !skip.has(person.id)).map((person) => ({ person, reason: memberReason(person) }))
        : picks;

    const ask = ({ person }: Choice) => {
        void write({ kind: 'ask', slotId: slot.id, personId: person.id }).then((updated) => {
            const sent = updated?.asks.find((candidate) => candidate.person.id === person.id);

            if (sent) {
                offerUndo({
                    message: `Asked ${person.name} to play ${part} on ${songTitle}`,
                    onUndo: () => void write({ kind: 'stop-asking', slotId: slot.id, askId: sent.id }),
                });
            }
        });
        onClose();
    };

    const putOn = ({ person }: Choice) => {
        void write({ kind: 'put-on', slotId: slot.id, personId: person.id }).then((updated) => {
            if (updated) {
                offerUndo({ message: `Put ${person.name} on ${part}`, onUndo: putBack(slot) });
            }
        });
        onClose();
    };

    const writeIn = () => {
        const name = search.trim();

        void write({ kind: 'write-in', slotId: slot.id, name }).then((updated) => {
            if (updated) {
                offerUndo({ message: `Wrote ${name} in on ${part}`, onUndo: putBack(slot) });
            }
        });
        onClose();
    };

    const list =
        choices.length > 0 ? (
            <ul className="flex w-full flex-col gap-1" aria-label={isSearching ? 'Members' : 'Suggestions'}>
                {choices.map((choice) => (
                    <PickRow
                        key={choice.person.id}
                        choice={choice}
                        isSelected={selectedId === choice.person.id}
                        onSelect={() => setSelectedId(selectedId === choice.person.id ? null : choice.person.id)}
                        onAsk={canAsk ? () => ask(choice) : undefined}
                        onPutOn={() => putOn(choice)}
                    />
                ))}
            </ul>
        ) : null;

    return (
        <Line label={`Who's playing ${part}?`}>
            {onMe ? (
                <LineButton tone="you" onClick={onMe}>
                    Me
                </LineButton>
            ) : null}
            {isSearching ? null : list}
            <label htmlFor={inputId} className="sr-only">
                Type a name
            </label>
            <input id={inputId} value={search} placeholder="Type a name" onChange={(event) => setSearch(event.target.value)} className={field} />
            {isSearching ? (
                <>
                    {list}
                    <button type="button" className={cn(match, 'border-dashed font-semibold text-action-ink')} onClick={writeIn}>
                        + Write in “{search.trim()}” as a guest
                    </button>
                </>
            ) : null}
            <LineButton onClick={onClose}>Cancel</LineButton>
        </Line>
    );
}

type HeldLineProps = {
    jamId: number;
    slot: SheetSlot;
    /** Opens the picker to ask more people, or put someone on. */
    onPick: () => void;
    onRubOut: () => void;
    onClose: () => void;
    /** Whether members can be asked, or only put straight on: the set's `ask_to_play`. */
    canAsk?: boolean;
};

/**
 * Tapping a part on your set that's held or taken: who's asked (stop asking any of them, with
 * Undo), who's on it (take them off, or swap for someone else), and rubbing the part out.
 */
export function SlotChoicesLine({ jamId, slot, onPick, onRubOut, onClose, canAsk = true }: HeldLineProps) {
    const { write, offerUndo } = useChoose(jamId);
    const part = slot.part.name.toLowerCase();
    const holder = slot.person;
    const waitingOn = slot.asks.map((ask) => ask.person.name).join(' or ');
    const label = holder ? `${holder.name}'s on ${part}` : `Waiting on ${waitingOn} for ${part}`;

    return (
        <Line label={label}>
            {holder && slot.asks.length > 0 ? <p className="w-full text-sm text-muted">Asked {waitingOn} to swap in.</p> : null}
            {holder && slot.swap_asks.length > 0 ? (
                <p className="w-full text-sm text-muted">
                    {slot.swap_asks.map((ask) => ask.person.name).join(' and ')} asked {holder.name} for this.
                </p>
            ) : null}
            {holder ? (
                <>
                    <LineButton
                        onClick={() => {
                            void write({ kind: 'take-off', slotId: slot.id });
                            offerUndo({
                                message: `Took ${holder.name} off ${part}`,
                                onUndo: () => void write({ kind: 'put-on', slotId: slot.id, personId: holder.id }),
                            });
                            onClose();
                        }}
                    >
                        Take {holder.name} off
                    </LineButton>
                    <LineButton onClick={onPick}>Swap for someone else</LineButton>
                </>
            ) : (
                <LineButton onClick={onPick}>{canAsk ? '+ Ask someone else too' : '+ Put someone on'}</LineButton>
            )}
            {slot.asks.map((ask) => (
                <LineButton
                    key={ask.id}
                    onClick={() => {
                        void write({ kind: 'stop-asking', slotId: slot.id, askId: ask.id });
                        offerUndo({
                            message: `Stopped asking ${ask.person.name}`,
                            onUndo: () => void write({ kind: 'ask-again', slotId: slot.id, askId: ask.id }),
                        });
                    }}
                >
                    Stop asking {ask.person.name}
                </LineButton>
            ))}
            <LineButton tone="problem" onClick={onRubOut}>
                Rub out {part}
            </LineButton>
            <LineButton onClick={onClose}>Close</LineButton>
        </Line>
    );
}

/** "I'm in" / "Not this time" for an ask on you. */
export function useAnswerAsk(jamId: number) {
    const { tell } = useUndo();
    const whoPlays = useWhoPlays(jamId, tell);

    return (slot: SheetSlot, songTitle: string, answer: 'in' | 'not-this-time') => {
        const yours = slot.asks.find((ask) => ask.person.kind === 'you');

        if (!yours) {
            return;
        }

        whoPlays.mutate(
            { kind: answer === 'in' ? 'accept' : 'decline', slotId: slot.id, askId: yours.id },
            {
                onSuccess: () =>
                    tell(
                        answer === 'in'
                            ? `You're on ${slot.part.name.toLowerCase()} for ${songTitle}`
                            : `Not this time: ${slot.part.name.toLowerCase()} on ${songTitle}`,
                    ),
            },
        );
    };
}
