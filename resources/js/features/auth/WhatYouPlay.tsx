import { useQuery } from '@tanstack/react-query';
import { CheckIcon } from '@heroicons/react/20/solid';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { partsOptions } from '@/features/sheet/setQueries';
import { useSetMyParts } from './queries';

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
                <h2 className="font-display text-xl font-bold">You're in, {name}</h2>
                <p className="text-sm text-muted">What do you play? It helps people running sets think of you.</p>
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
                                'inline-flex min-h-11 items-center gap-1 rounded-[4px] border-[1.5px] px-3.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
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
                <p role="alert" className="text-sm text-problem-ink">
                    Couldn't save that. Try again, or skip for now.
                </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    disabled={setMyParts.isPending}
                    onClick={() => (picked.length === 0 ? onDone() : setMyParts.mutate(picked, { onSuccess: onDone }))}
                    className="min-h-12 flex-1 rounded-lg bg-ink font-bold text-surface disabled:opacity-60"
                >
                    Done
                </button>
                <button type="button" onClick={onDone} className="min-h-12 rounded-lg border-[1.5px] border-muted/45 px-4 font-semibold">
                    Skip for now
                </button>
            </div>
        </div>
    );
}
