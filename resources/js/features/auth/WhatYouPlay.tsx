import { useQuery } from '@tanstack/react-query';
import { CheckIcon } from '@heroicons/react/20/solid';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { partsOptions } from '@/features/sheet/setQueries';
import { useSetMyParts } from './queries';
import { filledButton, plainButton } from '@/components/buttons';

/**
 * "What do you play?" straight after joining. Optional: Skip leaves it empty. It feeds the
 * "Plays bass" quick picks in Who's playing?.
 */
export function WhatYouPlay({ name, onDone }: { name: string; onDone: () => void }) {
    const { data: parts = [] } = useQuery(partsOptions());
    const setMyParts = useSetMyParts();
    const [picked, setPicked] = useState<number[]>([]);
    const standard = parts.filter((part) => part.is_standard);

    const toggle = (id: number) => setPicked((current) => (current.includes(id) ? current.filter((partId) => partId !== id) : [...current, id]));

    return (
        <div className="flex flex-col gap-4">
            <div>
                <h2 className="text-heading">You're in, {name}</h2>
                <p className="text-body text-muted">What do you play? People running sets can then think of you.</p>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="What do you play?">
                {standard.map((part) => {
                    const isPicked = picked.includes(part.id);

                    return (
                        <button
                            key={part.id}
                            type="button"
                            aria-pressed={isPicked}
                            onClick={() => toggle(part.id)}
                            className={cn(
                                'inline-flex min-h-11 items-center gap-1 rounded-[4px] border-[1.5px] px-4 text-body font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                                isPicked ? 'border-you-ink bg-you-soft text-you-ink' : 'border-muted/45 text-ink',
                            )}
                        >
                            {isPicked ? <CheckIcon className="size-4" aria-hidden="true" /> : null}
                            {part.name}
                        </button>
                    );
                })}
            </div>
            {setMyParts.isError ? (
                <p role="alert" className="text-body text-problem-ink">
                    Couldn't save that. Try again, or skip for now.
                </p>
            ) : null}
            <div className="flex items-center justify-end gap-4">
                <button type="button" onClick={onDone} className={plainButton}>
                    Skip for now
                </button>
                <button
                    type="button"
                    disabled={setMyParts.isPending}
                    onClick={() => (picked.length === 0 ? onDone() : setMyParts.mutate(picked, { onSuccess: onDone }))}
                    className={filledButton}
                >
                    Done
                </button>
            </div>
        </div>
    );
}
