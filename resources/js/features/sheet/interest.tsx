import { outlinedButton, plainButton } from '@/components/buttons';
import { useUndo } from '@/components/UndoToast';
import { listInWords } from '@/lib/words';
import type { SheetSlot } from './queries';
import { useWhoPlays } from './whoPlays';

/**
 * "I'm interested" in a part (agreed 2026-12-21, mock-up refreshed 2027-01-01): a member saying
 * they might play it. Everyone sees who; nothing changes hands.
 */

/** What a note says under the name: "You're interested", or "2 interested", or nothing. */
export function interestWords(slot: SheetSlot): { interest?: string; isYourInterest: boolean } {
    if (slot.interested.some((person) => person.kind === 'you')) {
        return { interest: 'You’re interested', isYourInterest: true };
    }

    return { interest: slot.interested.length > 0 ? `${slot.interested.length} interested` : undefined, isYourInterest: false };
}

export function isInterested(slot: SheetSlot): boolean {
    return slot.interested.some((person) => person.kind === 'you');
}

/** "Sam and Lee are interested", leaving you out, or null when nobody else is. */
export function othersInterested(slot: SheetSlot): string | null {
    const names = slot.interested.filter((person) => person.kind !== 'you').map((person) => person.name);

    return names.length === 0 ? null : `${listInWords(names)} ${names.length === 1 ? 'is' : 'are'} interested`;
}

/** Saying you're interested or not, each with Undo. */
export function useInterest(jamId: number) {
    const { offerUndo, tell } = useUndo();
    const whoPlays = useWhoPlays(jamId, tell);
    const send = (kind: 'interest' | 'not-interested', slotId: number) => whoPlays.mutateAsync({ kind, slotId }).catch(() => null);

    const show = (slot: SheetSlot, songTitle: string) => {
        void send('interest', slot.id).then((updated) => {
            if (updated) {
                offerUndo({
                    message: `You’re interested in ${slot.part.name.toLowerCase()} on ${songTitle}`,
                    onUndo: () => void send('not-interested', slot.id),
                });
            }
        });
    };

    const drop = (slot: SheetSlot, songTitle: string) => {
        void send('not-interested', slot.id).then((updated) => {
            if (updated) {
                offerUndo({ message: `Not interested in ${slot.part.name.toLowerCase()} on ${songTitle} now`, onUndo: () => void send('interest', slot.id) });
            }
        });
    };

    return { show, drop };
}

/** "I'm interested" in a line, or "Not interested now" when you already are. */
export function InterestButton({
    jamId,
    slot,
    songTitle,
    onDone,
    namesPart = false,
}: {
    jamId: number;
    slot: SheetSlot;
    songTitle: string;
    onDone: () => void;
    /** "I'm interested in drums", where the line isn't already about the part (the runner's tray). */
    namesPart?: boolean;
}) {
    const { show, drop } = useInterest(jamId);
    const part = slot.part.name.toLowerCase();

    if (isInterested(slot)) {
        return (
            <button
                type="button"
                aria-label={`Not interested in ${part} on ${songTitle} now`}
                onClick={() => {
                    drop(slot, songTitle);
                    onDone();
                }}
                className={plainButton}
            >
                Not interested now
            </button>
        );
    }

    if (!slot.abilities.show_interest) {
        return null;
    }

    return (
        <button
            type="button"
            aria-label={`I’m interested in ${part} on ${songTitle}`}
            onClick={() => {
                show(slot, songTitle);
                onDone();
            }}
            className={outlinedButton}
        >
            {namesPart ? `I’m interested in ${part}` : 'I’m interested'}
        </button>
    );
}
