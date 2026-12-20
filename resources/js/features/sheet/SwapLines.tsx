import { useUndo } from '@/components/UndoToast';
import type { SlotChoice } from '@/components/Slot';
import { listInWords } from '@/lib/words';
import type { SheetSlot } from './queries';
import { Line, LineButton } from './SetLines';
import { useWhoPlays, type WhoPlaysWrite } from './whoPlays';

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
    return slots.some((slot) => slot.abilities.ask_to_swap || slot.ask_to_swap_refusal !== null || yourAsk(slot) !== undefined);
}

type AskForPartProps = {
    jamId: number;
    /** The parts one person holds on this song (one note). */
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
            <Line label={isWaiting ? `Waiting on ${holder} for ${part}` : `${holder}'s on ${part}`}>
                {isWaiting ? <LineButton onClick={() => stopAsking(only)}>Stop asking</LineButton> : null}
                {!isWaiting && only.abilities.ask_to_swap ? (
                    <LineButton tone="go" label={`Ask ${holder} for ${part} on ${songTitle}`} onClick={() => ask(only)}>
                        Ask {holder} for {part}
                    </LineButton>
                ) : null}
                {!isWaiting && only.ask_to_swap_refusal ? <p className="w-full text-sm text-muted">{only.ask_to_swap_refusal}</p> : null}
                {only.abilities.ask_to_swap && only.would_free.length > 0 ? (
                    <p className="w-full text-sm text-muted">
                        You're on {listInWords(only.would_free.map((freed) => freed.part.toLowerCase()))} for this song. If {holder} says yes, you'll come off{' '}
                        {only.would_free.length === 1 ? 'it' : 'those parts'}.
                    </p>
                ) : null}
                <LineButton onClick={onClose}>Close</LineButton>
            </Line>
        );
    }

    return (
        <Line label={askable.length > 0 ? `Ask ${holder} for a part` : `${holder}'s on these parts`}>
            {askable.map((slot) => (
                <LineButton key={slot.id} tone="go" label={`Ask ${holder} for ${slot.part.name.toLowerCase()} on ${songTitle}`} onClick={() => ask(slot)}>
                    {slot.part.name}
                </LineButton>
            ))}
            {slots
                .filter((slot) => yourAsk(slot))
                .map((slot) => (
                    <LineButton key={slot.id} onClick={() => stopAsking(slot)}>
                        Stop asking for {slot.part.name.toLowerCase()}
                    </LineButton>
                ))}
            {slots
                .filter((slot) => !slot.abilities.ask_to_swap && slot.ask_to_swap_refusal)
                .map((slot) => (
                    <p key={slot.id} className="w-full text-sm text-muted">
                        {slot.part.name}: {slot.ask_to_swap_refusal}
                    </p>
                ))}
            <LineButton onClick={onClose}>Close</LineButton>
        </Line>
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
                label: `Let ${ask.person.name} have it`,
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
                label: 'Keep it',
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
