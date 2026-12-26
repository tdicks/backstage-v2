import { CheckIcon } from '@heroicons/react/20/solid';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { useUndo } from '@/components/UndoToast';
import { AuthField } from '@/features/auth/AuthField';
import { fieldError, otherProblem } from '@/features/auth/problems';
import { useSetMyParts, type Me } from '@/features/auth/queries';
import { partsOptions, type PartOption } from '@/features/sheet/setQueries';
import { cn } from '@/lib/cn';
import { useWriteInMyPart } from './account';

const chip =
    'inline-flex min-h-11 items-center gap-1 rounded-[4px] border-[1.5px] px-4 text-body font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

function playersSay(players: number | undefined): string {
    if (!players) {
        return '';
    }

    return players === 1 ? '1 person plays it' : `${players} people play it`;
}

/**
 * You › What you play: the standard parts and anything you've written in, tapped on and off. Each tap
 * saves; taking one off offers Undo. Feeds "Plays bass" when someone running a set picks who plays.
 */
export function WhatYouPlayView({ me }: { me: Me }) {
    const { data: parts = [] } = useQuery(partsOptions());
    const setMyParts = useSetMyParts();
    const writeIn = useWriteInMyPart();
    const { offerUndo } = useUndo();
    const [picked, setPicked] = useState<number[]>(() => me.parts.map((part) => part.id));
    const pickedRef = useRef(picked);
    const [typed, setTyped] = useState('');

    const save = (next: number[]) => {
        pickedRef.current = next;
        setPicked(next);
        setMyParts.mutate(next, {
            onError: () => {
                pickedRef.current = me.parts.map((part) => part.id);
                setPicked(pickedRef.current);
            },
        });
    };

    const toggle = (part: { id: number; name: string }) => {
        const current = pickedRef.current;

        if (!current.includes(part.id)) {
            save([...current, part.id]);

            return;
        }

        save(current.filter((id) => id !== part.id));
        offerUndo({
            message: `Took off ${part.name}`,
            onUndo: () => (pickedRef.current.includes(part.id) ? undefined : save([...pickedRef.current, part.id])),
        });
    };

    const yours = new Set([...picked, ...me.parts.map((part) => part.id)]);
    const shown: { id: number; name: string }[] = parts.filter((part) => part.is_standard || yours.has(part.id));

    for (const part of me.parts) {
        if (!shown.some((each) => each.id === part.id)) {
            shown.push(part);
        }
    }

    const search = typed.trim().toLowerCase();
    const suggestions: PartOption[] =
        search === '' ? [] : parts.filter((part) => !part.is_standard && !picked.includes(part.id) && part.name.toLowerCase().includes(search)).slice(0, 5);
    const exact = parts.find((part) => part.name.toLowerCase() === search);

    const pick = (part: PartOption) => {
        setTyped('');

        if (!pickedRef.current.includes(part.id)) {
            save([...pickedRef.current, part.id]);
        }
    };

    const add = (event?: FormEvent<HTMLFormElement>) => {
        event?.preventDefault();

        if (search === '') {
            return;
        }

        if (exact) {
            pick(exact);

            return;
        }

        writeIn.mutate(typed, {
            onSuccess: (updated) => {
                setTyped('');
                pickedRef.current = updated.parts.map((part) => part.id);
                setPicked(pickedRef.current);
            },
        });
    };

    const saving = setMyParts.isPending || writeIn.isPending;
    const saved = !saving && (setMyParts.isSuccess || writeIn.isSuccess);
    const problem = otherProblem(setMyParts.error) ?? otherProblem(writeIn.error);

    return (
        <div className="paper flex flex-col gap-4 rounded-[4px] p-4">
            <div>
                <h2 className="text-body font-bold">What you play</h2>
                <p className="text-detail text-muted">Helps people running sets think of you.</p>
            </div>
            <div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="What you play">
                    {shown.map((part) => {
                        const isPicked = picked.includes(part.id);

                        return (
                            <button
                                key={part.id}
                                type="button"
                                aria-pressed={isPicked}
                                onClick={() => toggle(part)}
                                className={cn(chip, isPicked ? 'border-you-ink bg-you-soft text-you-ink' : 'border-muted/45 text-ink')}
                            >
                                {isPicked ? <CheckIcon className="size-4" aria-hidden="true" /> : null}
                                {part.name}
                            </button>
                        );
                    })}
                </div>
                <p role="status" className="mt-2 min-h-6 text-body font-semibold">
                    {problem ? (
                        <span className="text-problem-ink">{problem}</span>
                    ) : saved ? (
                        <span className="text-others-ink">✓ Saved</span>
                    ) : saving ? (
                        <span className="text-muted">Saving…</span>
                    ) : null}
                </p>
            </div>
            <form onSubmit={add} noValidate className="flex flex-col gap-2">
                <AuthField
                    label="Something else"
                    hint="not on the list"
                    type="text"
                    autoComplete="off"
                    value={typed}
                    error={fieldError(writeIn.error, 'name')}
                    onChange={setTyped}
                />
                {search !== '' ? (
                    <ul className="overflow-hidden rounded-lg border border-rule bg-surface" aria-label="Matching parts">
                        {suggestions.map((part) => (
                            <li key={part.id} className="border-t border-rule first:border-t-0">
                                <button
                                    type="button"
                                    onClick={() => pick(part)}
                                    className="flex min-h-11 w-full items-center gap-2 px-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
                                >
                                    {part.name}
                                    <span className="ml-auto text-detail text-muted">{playersSay(part.players)}</span>
                                </button>
                            </li>
                        ))}
                        {exact ? null : (
                            <li className="border-t border-rule first:border-t-0">
                                <button
                                    type="submit"
                                    disabled={writeIn.isPending}
                                    className="flex min-h-11 w-full items-center px-3 text-left font-semibold text-you-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:opacity-60"
                                >
                                    + Add “{typed.trim()}”
                                </button>
                            </li>
                        )}
                    </ul>
                ) : null}
            </form>
            <p className="border-t border-rule pt-3 text-body text-muted">
                Shows as “Plays bass” when someone running a set picks who plays bass. It isn't shown anywhere else.
            </p>
        </div>
    );
}
