import { useState } from 'react';
import { filledButton, plainButton } from '@/components/buttons';
import { cn } from '@/lib/cn';
import { jamDate } from '@/lib/dates';

type Choice = { id: number; name: string; starts_on: string; venue_name?: string | null };

/**
 * Jams to put a set on, said once (user decision 2027-01-02, mock-up
 * https://claude.ai/artifact/NCZtM4cFBWAbqSxtDEaTDm): a heading, each jam a plain row, and tapping
 * one opens a line under it asking to confirm, with one button. Nothing happens on a stray tap.
 */
export function JamChoices({
    heading,
    jams,
    action,
    question,
    isPending,
    onChoose,
}: {
    heading: string;
    jams: Choice[];
    /** The button's word: "Move" or "Schedule". */
    action: string;
    /** The confirm line for a jam: "Move Heavy hour to Tuesday jam? Names on parts go with it." */
    question: (jam: Choice) => string;
    isPending: boolean;
    onChoose: (jam: Choice) => void;
}) {
    const [chosenId, setChosenId] = useState<number | null>(null);

    return (
        <div className="pb-2">
            <p className="text-detail font-semibold text-muted">{heading}</p>
            <ul aria-label={heading}>
                {jams.map((jam) => {
                    const isChosen = jam.id === chosenId;

                    return (
                        <li key={jam.id} className="border-t border-dashed border-rule last:border-b">
                            <button
                                type="button"
                                aria-expanded={isChosen}
                                onClick={() => setChosenId(isChosen ? null : jam.id)}
                                className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-body focus-visible:outline-2 focus-visible:outline-ink"
                            >
                                <span className="min-w-0">
                                    {jamDate(jam.starts_on)} · <span className="font-semibold">{jam.name}</span>
                                    {jam.venue_name ? ` · ${jam.venue_name}` : null}
                                </span>
                                <span className="flex-none text-muted" aria-hidden="true">
                                    {isChosen ? '⌄' : '›'}
                                </span>
                            </button>
                            {isChosen ? (
                                <div className="mb-2 rounded-[3px] border border-rule bg-white p-2.5 text-body">
                                    <p>{question(jam)}</p>
                                    <div className="mt-2 flex justify-end gap-2">
                                        <button type="button" onClick={() => setChosenId(null)} className={cn(plainButton, 'px-1')}>
                                            Cancel
                                        </button>
                                        <button type="button" disabled={isPending} onClick={() => onChoose(jam)} className={filledButton}>
                                            {action}
                                        </button>
                                    </div>
                                </div>
                            ) : null}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
