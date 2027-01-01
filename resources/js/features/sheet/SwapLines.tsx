import { PersonName } from '@/components/PersonLink';
import { useUndo } from '@/components/UndoToast';
import type { SlotChoice } from '@/components/Slot';
import { listInWords } from '@/lib/words';
import type { SheetSlot } from './queries';
import { useWhoPlays, type WhoPlaysWrite } from './whoPlays';
import { filledButton, plainButton } from '@/components/buttons';
import { Tray, TrayPair, TrayRow, TrayRows } from './Tray';
import { InterestButton, isInterested, othersInterested } from './interest';

/** Writes a change; failures (and "This part changed") are told by the hook. */
function useSwapWrite(jamId: number) {
    const { offerUndo, tell } = useUndo();
    const whoPlays = useWhoPlays(jamId, tell);
    const write = (change: WhoPlaysWrite) => whoPlays.mutateAsync(change).catch(() => null);

    return { write, offerUndo };
}

function yourAsk(slot: SheetSlot) {
    return slot.swap_asks.find((ask) => ask.person.kind === 'you');
}

/** Someone else's note on a set you don't run is worth tapping: you can ask for it, or the sheet says why not. */
export function canOpenSwapLine(slots: readonly SheetSlot[]): boolean {
    return slots.some(
        (slot) =>
            slot.abilities.ask_to_swap ||
            slot.abilities.show_interest ||
            isInterested(slot) ||
            slot.ask_to_swap_refusal !== null ||
            yourAsk(slot) !== undefined,
    );
}

type AskForPartProps = {
    jamId: number;
    /** The slot whose note was tapped. */
    slots: readonly SheetSlot[];
    songTitle: string;
    onClose: () => void;
};

/**
 * Tapping someone else's note: "Ask Jo for bass" (one button per part when they hold several),
 * "Stop asking" once you've asked, or why you can't ask. Nothing on the sheet changes until they answer.
 */
export function AskForPartLine({ jamId, slots, songTitle, onClose }: AskForPartProps) {
    const { write, offerUndo } = useSwapWrite(jamId);
    const holder = slots[0]?.person?.name ?? 'Someone';
    const [only] = slots;
    const askable = slots.filter((slot) => slot.abilities.ask_to_swap && !yourAsk(slot));

    const ask = (slot: SheetSlot) => {
        const part = slot.part.name.toLowerCase();

        void write({ kind: 'ask-to-swap', slotId: slot.id }).then((updated) => {
            const asked = updated ? yourAsk(updated) : undefined;

            if (asked) {
                offerUndo({
                    message: `Asked ${holder} for ${part}`,
                    onUndo: () => void write({ kind: 'stop-asking-to-swap', slotId: slot.id, swapAskId: asked.id }),
                });
            }
        });
    };

    const stopAsking = (slot: SheetSlot) => {
        const asked = yourAsk(slot);

        if (!asked) {
            return;
        }

        void write({ kind: 'stop-asking-to-swap', slotId: slot.id, swapAskId: asked.id });
        offerUndo({
            message: `Stopped asking ${holder} for ${slot.part.name.toLowerCase()}`,
            onUndo: () => void write({ kind: 'ask-to-swap-again', slotId: slot.id, swapAskId: asked.id }),
        });
    };

    if (slots.length === 1 && only) {
        const part = only.part.name.toLowerCase();
        const isWaiting = yourAsk(only) !== undefined;

        return (
            <Tray
                label={isWaiting ? `Waiting on ${holder} for ${part}` : `${holder}'s on ${part}`}
                heading={
                    isWaiting ? (
                        <>
                            Waiting on <PersonName person={only.person} /> for {part}
                        </>
                    ) : (
                        <>
                            <PersonName person={only.person} />
                            's on {part}
                        </>
                    )
                }
            >
                {othersInterested(only) ? <p className="text-detail text-muted">{othersInterested(only)}</p> : null}
                {isInterested(only) ? <p className="text-detail text-muted">You're interested in {part}.</p> : null}
                {!isWaiting && only.ask_to_swap_refusal ? <p className="mt-1 text-body text-muted">{only.ask_to_swap_refusal}</p> : null}
                {only.abilities.ask_to_swap && only.would_free.length > 0 ? (
                    <p className="mt-1 text-body text-muted">
                        You're on {listInWords(only.would_free.map((freed) => freed.part.toLowerCase()))} for this song. If {holder} says yes, you'll come off{' '}
                        {only.would_free.length === 1 ? 'that part' : 'those parts'}.
                    </p>
                ) : null}
                <TrayPair>
                    {isWaiting ? (
                        <button type="button" onClick={() => stopAsking(only)} className={plainButton}>
                            Stop asking
                        </button>
                    ) : (
                        <button type="button" onClick={onClose} className={plainButton}>
                            {only.abilities.ask_to_swap ? 'Cancel' : 'Close'}
                        </button>
                    )}
                    <InterestButton jamId={jamId} slot={only} songTitle={songTitle} onDone={onClose} />
                    {!isWaiting && only.abilities.ask_to_swap ? (
                        <button type="button" aria-label={`Ask ${holder} for ${part} on ${songTitle}`} onClick={() => ask(only)} className={filledButton}>
                            Ask {holder} for {part}
                        </button>
                    ) : null}
                </TrayPair>
            </Tray>
        );
    }

    return (
        <Tray
            label={askable.length > 0 ? `Ask ${holder} for a part` : `${holder}'s on these parts`}
            heading={
                askable.length > 0 ? (
                    <>
                        Ask <PersonName person={slots[0]?.person ?? null} /> for a part
                    </>
                ) : (
                    <>
                        <PersonName person={slots[0]?.person ?? null} />
                        's on these parts
                    </>
                )
            }
        >
            <TrayRows>
                {askable.map((slot) => (
                    <TrayRow
                        key={slot.id}
                        mark="+"
                        tone="go"
                        title={slot.part.name}
                        label={`Ask ${holder} for ${slot.part.name.toLowerCase()} on ${songTitle}`}
                        detail={`Ask ${holder} for the part`}
                        onClick={() => ask(slot)}
                    />
                ))}
                {slots
                    .filter((slot) => yourAsk(slot))
                    .map((slot) => (
                        <TrayRow
                            key={slot.id}
                            mark={holder.trim().charAt(0).toUpperCase()}
                            title={`Stop asking for ${slot.part.name.toLowerCase()}`}
                            detail="With Undo"
                            onClick={() => stopAsking(slot)}
                        />
                    ))}
            </TrayRows>
            {slots
                .filter((slot) => !slot.abilities.ask_to_swap && slot.ask_to_swap_refusal)
                .map((slot) => (
                    <p key={slot.id} className="py-2 text-body text-muted">
                        {slot.part.name}: {slot.ask_to_swap_refusal}
                    </p>
                ))}
        </Tray>
    );
}

/**
 * The answers on your note when people have asked for it: "Let Sam have it" for each of them,
 * then "Keep it". Both can be undone.
 */
export function useSwapChoices(jamId: number) {
    const { write, offerUndo } = useSwapWrite(jamId);

    return (slot: SheetSlot, songTitle: string): SlotChoice[] => {
        const part = slot.part.name.toLowerCase();
        const asks = slot.swap_asks;

        return [
            ...asks.map((ask) => ({
                label: `Let ${ask.person.name} have ${part}`,
                isPrimary: true,
                onPress: () =>
                    void write({ kind: 'let-have', slotId: slot.id, swapAskId: ask.id }).then((updated) => {
                        if (updated) {
                            offerUndo({
                                message: `${ask.person.name}'s on ${part} now`,
                                onUndo: () => void write({ kind: 'take-back', slotId: slot.id, swapAskId: ask.id }),
                            });
                        }
                    }),
            })),
            {
                label: `Keep ${part}`,
                onPress: () => {
                    asks.forEach((ask) => void write({ kind: 'keep', slotId: slot.id, swapAskId: ask.id }));
                    offerUndo({
                        message: `Kept ${part} on ${songTitle}`,
                        onUndo: () => asks.forEach((ask) => void write({ kind: 'ask-to-swap-again', slotId: slot.id, swapAskId: ask.id })),
                    });
                },
            },
        ];
    };
}
