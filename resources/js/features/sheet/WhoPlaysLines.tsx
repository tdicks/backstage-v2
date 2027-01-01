import { useQuery } from '@tanstack/react-query';
import { PersonName } from '@/components/PersonLink';
import { Placeholder, useFadeInAfterLoading } from '@/components/Placeholder';
import { useId, useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { listInWords } from '@/lib/words';
import { useUndoUnlessChanged, type SheetSlot } from './queries';
import { field, match } from './SetLines';
import { peopleSearchOptions, type Member } from './setQueries';
import { quickPicksOptions, useWhoPlays, type FreedPart, type WhoPlaysWrite } from './whoPlays';
import { filledButton, plainButton } from '@/components/buttons';
import { RowMore, Tray, TrayPair, TrayRow, TrayRows } from './Tray';
import { InterestButton, isInterested, othersInterested, type InterestSlot } from './interest';

type Choice = { person: Member; reason: string; frees?: string | null; is_interested?: boolean };

/** "lead guitar and keys are free", "lead guitar is free". */
export function freedInWords(freed: readonly FreedPart[]): string {
    return `${listInWords(freed.map((part) => part.part.toLowerCase()))} ${freed.length === 1 ? 'is' : 'are'} free`;
}

/** Writes a change and offers Undo; failures are told by the hook. */
function useChoose(jamId: number) {
    const { offerUndo, tell } = useUndo();
    const whoPlays = useWhoPlays(jamId, tell);
    const write = (change: WhoPlaysWrite) => whoPlays.mutateAsync(change).catch(() => null);
    const unlessChanged = useUndoUnlessChanged(jamId, tell);

    /**
     * Undo for putting someone on (`leftWith`): whoever was on it goes back, or the part is free
     * again, unless someone else has changed it since.
     */
    const putBack = (slot: SheetSlot, leftWith: number | null) =>
        unlessChanged(
            slot.id,
            leftWith,
            () => void write(slot.person ? { kind: 'put-on', slotId: slot.id, personId: slot.person.id } : { kind: 'take-off', slotId: slot.id }),
        );

    /**
     * Undo for a swap or a move: off the new part, back on the freed ones that are still free. Says
     * which couldn't go back ("lead guitar (Jo has it)").
     */
    const swapBack = async (slotId: number, freed: readonly FreedPart[]) => {
        const result = await write({ kind: 'swap-back', slotId, freed: freed.map((part) => part.id) });

        if (result?.not_back && result.not_back.length > 0) {
            tell(`Couldn't give back ${listInWords(result.not_back)}`);
        }

        return result;
    };

    return { write, offerUndo, putBack, swapBack, unlessChanged };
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
    const { person, reason, frees, is_interested: isInterestedPick } = choice;

    return (
        <TrayRow
            mark={person.name.trim().charAt(0).toUpperCase()}
            tone="others"
            title={person.name}
            detail={reason}
            label={`${person.name}, ${isInterestedPick ? 'interested, ' : ''}${person.kind === 'guest' ? 'guest, ' : ''}${person.is_here ? 'here, ' : ''}${reason}${frees ? `, frees ${frees}` : ''}`}
            isExpanded={isSelected}
            isDim={person.attendance === 'not_coming'}
            onClick={onSelect}
            trailing={
                <span className="flex flex-none flex-wrap justify-end gap-1">
                    {isInterestedPick ? (
                        <span aria-hidden="true" className="rounded-[3px] bg-you-soft px-2 text-tag text-you-ink">
                            Interested
                        </span>
                    ) : null}
                    {frees ? (
                        <span aria-hidden="true" className="rounded-[3px] bg-action-soft px-2 text-tag text-action-ink">
                            Frees {frees}
                        </span>
                    ) : null}
                    {person.kind === 'guest' ? (
                        <span aria-hidden="true" className="rounded-[3px] border border-dashed border-others px-2 text-tag text-others-ink">
                            guest
                        </span>
                    ) : null}
                    {person.is_here ? (
                        <span aria-hidden="true" className="rounded-[3px] bg-others-soft px-2 text-tag text-others-ink">
                            Here
                        </span>
                    ) : null}
                </span>
            }
            below={
                isSelected ? (
                    // Put on: already agreed in person. Ask: they answer (agreed 2026-12-23). Put on is the
                    // filled one, on the right; Ask is plain words on the left (user decision 2027-01-01).
                    <TrayPair>
                        {onAsk ? (
                            <>
                                <button type="button" onClick={onAsk} className={plainButton}>
                                    Ask {person.name}
                                </button>
                                <button type="button" onClick={onPutOn} className={filledButton}>
                                    Put {person.name} on
                                </button>
                            </>
                        ) : (
                            <button type="button" onClick={onPutOn} className={filledButton}>
                                Put {person.name} on
                            </button>
                        )}
                    </TrayPair>
                ) : null
            }
        />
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
    /** Shown first as "Swap to drums" when the part clashes with yours on the song (`abilities.swap_to`). */
    onSwap?: () => void;
    /** Whether members can be asked (they answer), or only put straight on: the set's `ask_to_play`. */
    canAsk?: boolean;
};

/**
 * "Who's playing bass?" on a set you run: Me, quick picks with a few words on why, then a name box
 * that finds members or writes a guest in. Tapping a member offers "Ask Jo" (they answer) or
 * "Put Jo on" (already agreed in person). Taking the part off the song is in the song's line, not here.
 */
export function WhoPlaysLine({ jamId, slot, songTitle, onClose, onMe, onSwap, canAsk = true }: WhoPlaysLineProps) {
    const { write, offerUndo, putBack, swapBack, unlessChanged } = useChoose(jamId);
    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const inputId = useId();
    const part = slot.part.name.toLowerCase();
    const isSearching = search.trim().length >= 2;
    const { data: picks = [], isPending: isFindingPicks } = useQuery(quickPicksOptions(slot.id));
    const picksFadeIn = useFadeInAfterLoading(isFindingPicks);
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

    // Someone on a clashing part is moved: the server takes them off it, and Undo puts them back.
    const putOn = ({ person }: Choice) => {
        void write({ kind: 'put-on', slotId: slot.id, personId: person.id }).then((updated) => {
            const freed = updated?.freed ?? [];

            if (updated && freed.length > 0) {
                offerUndo({
                    message: `${person.name}'s on ${part} · ${freedInWords(freed)}`,
                    onUndo: unlessChanged(
                        slot.id,
                        person.id,
                        () => void swapBack(slot.id, freed).then(() => (slot.person ? putBack(slot, null)() : undefined)),
                    ),
                });
            } else if (updated) {
                offerUndo({ message: `Put ${person.name} on ${part}`, onUndo: putBack(slot, person.id) });
            }
        });
        onClose();
    };

    const writeIn = () => {
        const name = search.trim();

        void write({ kind: 'write-in', slotId: slot.id, name }).then((updated) => {
            if (updated) {
                offerUndo({ message: `Wrote ${name} in on ${part}`, onUndo: putBack(slot, updated.person?.id ?? null) });
            }
        });
        onClose();
    };

    const people = !Array.isArray(choices)
        ? null
        : choices.map((choice) => (
              <PickRow
                  key={choice.person.id}
                  choice={choice}
                  isSelected={selectedId === choice.person.id}
                  onSelect={() => setSelectedId(selectedId === choice.person.id ? null : choice.person.id)}
                  onAsk={canAsk && choice.person.kind !== 'guest' ? () => ask(choice) : undefined}
                  onPutOn={() => putOn(choice)}
              />
          ));

    return (
        <Tray label={`Who's playing ${part}?`}>
            <TrayRows label={isSearching ? 'Members' : 'Suggestions'} className={isSearching ? null : picksFadeIn}>
                {onMe && !isSearching ? <TrayRow mark="✓" tone="you" title="Me" onClick={onMe} /> : null}
                {!onMe && onSwap && !isSearching ? <TrayRow mark="✓" tone="you" title={`Swap to ${part}`} onClick={onSwap} /> : null}
                {isSearching || !isFindingPicks ? people : null}
            </TrayRows>
            {!isSearching && isFindingPicks ? <Placeholder label={`Finding people for ${part}`} rows={4} shape="person" className="w-full" /> : null}
            <label htmlFor={inputId} className="sr-only">
                Type a name
            </label>
            <input id={inputId} value={search} placeholder="Type a name" onChange={(event) => setSearch(event.target.value)} className={cn(field, 'my-2')} />
            {!isSearching && slot.person === null ? (
                // A runner can say they might play it too: the part stays free for others, with them as
                // the fallback (option 4, agreed 2027-01-01). Under the field, so Me stays one tap.
                <div className="flex justify-end pb-2 empty:hidden">
                    <InterestButton jamId={jamId} slot={slot} songTitle={songTitle} onDone={onClose} namesPart />
                </div>
            ) : null}
            {isSearching ? (
                <button type="button" className={cn(match, 'mb-2 border-dashed font-semibold text-action-ink')} onClick={writeIn}>
                    + Write in “{search.trim()}” as a guest
                </button>
            ) : null}
        </Tray>
    );
}

/**
 * Tapping a free part that clashes with yours on this song: says what you're on and what taking it
 * frees, and offers "Swap to drums". One write does both; Undo puts you back where it can.
 */
export function SwapToLine({
    jamId,
    slot,
    yourParts,
    songTitle,
    onClose,
}: {
    jamId: number;
    slot: SheetSlot;
    yourParts: readonly string[];
    songTitle: string;
    onClose: () => void;
}) {
    const { write, offerUndo, swapBack } = useChoose(jamId);
    const part = slot.part.name.toLowerCase();
    const freeing = slot.would_free.map((freed) => freed.part.toLowerCase());
    const keeping = yourParts.map((name) => name.toLowerCase()).filter((name) => !freeing.includes(name));

    const swap = () => {
        void write({ kind: 'swap-to', slotId: slot.id }).then((updated) => {
            const freed = updated?.freed ?? [];

            if (updated) {
                offerUndo({
                    message: freed.length > 0 ? `You're on ${part} · ${freedInWords(freed)}` : `You're on ${part} on ${songTitle}`,
                    onUndo: () => void swapBack(slot.id, freed),
                });
            }
        });
        onClose();
    };

    return (
        <Tray label={`Swap to ${part}?`}>
            <p className="mt-1 text-body">
                You're on <strong className="font-semibold">{listInWords(freeing)}</strong> for this song. Taking {part} will{' '}
                {freeing.length === 1 ? 'free up that part' : 'free up those parts'} for someone else.
            </p>
            {keeping.length > 0 ? <p className="text-detail text-muted">You'd keep {listInWords(keeping)}.</p> : null}
            <TrayPair>
                <button type="button" onClick={onClose} className={plainButton}>
                    Keep my parts
                </button>
                <button type="button" onClick={swap} className={filledButton}>
                    Swap to {part}
                </button>
            </TrayPair>
        </Tray>
    );
}

/**
 * A free part you tapped: "Drums on Valerie is free", Cancel or Take it. Signing up takes two taps,
 * as it does when you run your own set (user decision 2027-01-01). On the real sheet (`interest`)
 * it also offers "I'm interested" and says who else is; once you are, it reads "You're interested
 * in drums" with "Not interested now" (agreed 2026-12-21, mock-up refreshed 2027-01-01).
 */
export function TakePartLine({
    part,
    songTitle,
    onTake,
    onClose,
    interest,
    className,
}: {
    part: string;
    songTitle: string;
    /** Absent when you can't take it, only say you're interested. */
    onTake?: () => void;
    onClose: () => void;
    className?: string;
    /**
     * Who's interested, and the I'm interested / Not interested now button (`InterestButton` on the
     * sheet, `InterestToggle` in lists). `isOnJam`: a set on a jam gets the 12:17 reminders; a planned
     * one has no date to remind before.
     */
    interest?: { slot: InterestSlot; isOnJam?: boolean; button: ReactNode };
}) {
    const yours = interest ? isInterested(interest.slot) : false;
    const others = interest ? othersInterested(interest.slot) : null;
    const lower = part.toLowerCase();

    return (
        <Tray label={yours ? `You're interested in ${lower}` : `${part} on ${songTitle} is free`} className={className}>
            {yours ? (
                <p className="text-detail text-muted">
                    Everyone can see you might play it.{interest?.isOnJam ? " You'll hear if it's still free nearer the jam." : ''}
                </p>
            ) : null}
            {others ? <p className="text-detail text-muted">{others}</p> : null}
            <TrayPair>
                {/* Only ways in, each with Undo: no Cancel; tapping the note again closes it (user decision 2027-01-01). */}
                {interest?.button}
                {onTake ? (
                    <button
                        type="button"
                        aria-label={`Take ${lower} on ${songTitle}`}
                        onClick={() => {
                            onTake();
                            onClose();
                        }}
                        className={filledButton}
                    >
                        Take it
                    </button>
                ) : null}
            </TrayPair>
        </Tray>
    );
}

/**
 * Your own part you tapped: "You're on bass for Valerie", Cancel or Take my name off. Two taps, as
 * for taking a part (user decision 2027-01-01).
 */
export function LeavePartLine({
    part,
    songTitle,
    onLeave,
    onClose,
    className,
}: {
    part: string;
    songTitle: string;
    onLeave: () => void;
    onClose: () => void;
    className?: string;
}) {
    const lower = part.toLowerCase();

    return (
        <Tray label={`You're on ${lower} for ${songTitle}`} className={className}>
            <TrayPair>
                <button type="button" onClick={onClose} className={plainButton}>
                    Cancel
                </button>
                <button
                    type="button"
                    aria-label={`Take my name off ${lower} on ${songTitle}`}
                    onClick={() => {
                        onLeave();
                        onClose();
                    }}
                    className={filledButton}
                >
                    Take my name off
                </button>
            </TrayPair>
        </Tray>
    );
}

type HeldLineProps = {
    jamId: number;
    slot: SheetSlot;
    /** Opens the picker to ask more people, or put someone on. */
    onPick: () => void;
    onClose: () => void;
    /** Whether members can be asked, or only put straight on: the set's `ask_to_play`. */
    canAsk?: boolean;
};

/**
 * Tapping a part on your set that's held or taken: who's asked (stop asking any of them, with
 * Undo), and who's on it (take them off, or swap for someone else). Removing the part is the song's
 * "Remove a part" (agreed 2026-12-24: it was here too, and rarely used).
 */
export function SlotChoicesLine({ jamId, slot, onPick, onClose, canAsk = true }: HeldLineProps) {
    const { write, offerUndo, unlessChanged } = useChoose(jamId);
    const part = slot.part.name.toLowerCase();
    const holder = slot.person;
    const waitingOn = slot.asks.map((ask) => ask.person.name).join(' or ');
    const label = holder ? `${holder.name}'s on ${part}` : `Waiting on ${waitingOn} for ${part}`;

    const initial = (name: string) => name.trim().charAt(0).toUpperCase();

    return (
        <Tray
            label={label}
            heading={
                holder ? (
                    <>
                        <PersonName person={holder} />
                        's on {part}
                    </>
                ) : undefined
            }
        >
            {holder && slot.asks.length > 0 ? <p className="mt-1 text-body text-muted">Asked {waitingOn} to swap in.</p> : null}
            {holder && slot.swap_asks.length > 0 ? (
                <p className="mt-1 text-body text-muted">
                    {slot.swap_asks.map((ask) => ask.person.name).join(' and ')} asked {holder.name} for this.
                </p>
            ) : null}
            <TrayRows>
                {holder ? (
                    <>
                        <TrayRow
                            mark={initial(holder.name)}
                            tone="others"
                            title={`Take ${holder.name} off`}
                            detail="With Undo"
                            onClick={() => {
                                void write({ kind: 'take-off', slotId: slot.id });
                                offerUndo({
                                    message: `Took ${holder.name} off ${part}`,
                                    onUndo: unlessChanged(slot.id, null, () => void write({ kind: 'put-on', slotId: slot.id, personId: holder.id })),
                                });
                                onClose();
                            }}
                        />
                        <TrayRow mark="+" tone="go" title="Swap for someone else" trailing={<RowMore />} onClick={onPick} />
                    </>
                ) : (
                    <TrayRow mark="+" tone="go" title={canAsk ? 'Ask someone else too' : 'Put someone on'} trailing={<RowMore />} onClick={onPick} />
                )}
                {slot.asks.map((ask) => (
                    <TrayRow
                        key={ask.id}
                        mark={initial(ask.person.name)}
                        title={`Stop asking ${ask.person.name}`}
                        detail="With Undo"
                        onClick={() => {
                            void write({ kind: 'stop-asking', slotId: slot.id, askId: ask.id });
                            offerUndo({
                                message: `Stopped asking ${ask.person.name}`,
                                onUndo: () => void write({ kind: 'ask-again', slotId: slot.id, askId: ask.id }),
                            });
                        }}
                    />
                ))}
            </TrayRows>
        </Tray>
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
