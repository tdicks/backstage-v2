import { MinusIcon, PlusIcon } from '@heroicons/react/20/solid';
import { useEffect, useState, type FormEvent } from 'react';
import { filledButton, plainButton } from '@/components/buttons';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { clockTime } from '@/lib/dates';
import type { JamSheet, SheetSet } from './queries';
import { freeJamLength, freeJamTimeLeft, isFreeJam, seesEstimates } from './tonight';
import { useTonight } from './tonightQueries';

/**
 * Free jams (user decision 2027-01-02, mock-up https://claude.ai/artifact/FhzqNMG2stYsT1C9d15KyX):
 * the host and admins add one to the running order like a set, with a name and a length and no
 * songs. It goes on stage with Start, and Finished records how long it really ran.
 */
export type FreeJamSet = SheetSet & { free_jam: NonNullable<SheetSet['free_jam']> };

/** 15 minutes to start, 5 to 60 in fives (user decision 2027-01-02). */
export const freeJamMinutes = { start: 15, least: 5, most: 60, step: 5 };

/** The small lilac "Free jam" tag on its row and card. */
export function FreeJamTag() {
    return <span className="rounded-[3px] bg-free-jam-soft! px-1.5 text-tag font-bold text-free-jam-ink ring-1 ring-free-jam-ink/25">Free jam</span>;
}

/** Adding, changing and taking out free jams, each with Undo. */
export function useFreeJams(sheet: JamSheet) {
    const { offerUndo, tell } = useUndo();
    const night = useTonight(sheet.id, tell);
    const write = (change: Parameters<typeof night.mutateAsync>[0]) => night.mutateAsync(change).catch(() => null);

    const add = (name: string | null, minutes: number, start = false) =>
        write({ kind: 'add-free-jam', name, minutes, start }).then((answer) => {
            const added = answer?.sheet.sets.filter(isFreeJam).sort((a, b) => b.id - a.id)[0];

            if (answer && added) {
                offerUndo({
                    message: start ? `${added.name} is on` : `Added ${added.name} to the order`,
                    onUndo: () =>
                        void (async () => {
                            if (start && (await write({ kind: 'clear-stage' })) === null) {
                                return;
                            }

                            await write({ kind: 'remove-free-jam', setId: added.id });
                        })(),
                });
            }

            return answer !== null;
        });

    const update = (set: FreeJamSet, name: string | null, minutes: number) =>
        write({ kind: 'update-free-jam', setId: set.id, name, minutes }).then((answer) => {
            if (answer) {
                offerUndo({
                    message: `Changed ${name ?? 'Free jam'}`,
                    onUndo: () => void write({ kind: 'update-free-jam', setId: set.id, name: set.name, minutes: set.free_jam.minutes }),
                });
            }

            return answer !== null;
        });

    const remove = (set: FreeJamSet) =>
        void write({ kind: 'remove-free-jam', setId: set.id }).then(
            (answer) => answer && offerUndo({ message: `Removed ${set.name}`, onUndo: () => void write({ kind: 'restore-free-jam', setId: set.id }) }),
        );

    return { add, update, remove, isPending: night.isPending };
}

/**
 * A free jam's name and length: "+ Free jam" in the order, the empty stage's Free jam, and Edit.
 * An empty name is just "Free jam".
 */
export function FreeJamForm({
    set,
    action,
    isSaving,
    onSave,
    onCancel,
}: {
    /** The free jam being changed; none for a new one. */
    set?: FreeJamSet;
    /** "Add to the order", "Start free jam" or "Save". */
    action: string;
    isSaving: boolean;
    onSave: (name: string | null, minutes: number) => void;
    onCancel: () => void;
}) {
    const [name, setName] = useState(set && set.name !== 'Free jam' ? set.name : '');
    const [minutes, setMinutes] = useState(set?.free_jam.minutes ?? freeJamMinutes.start);
    const step = (by: number) => setMinutes(Math.min(freeJamMinutes.most, Math.max(freeJamMinutes.least, minutes + by)));
    const stepper =
        'grid h-10 w-11 place-items-center rounded-[3px] border border-line bg-surface text-ink focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-35';

    const save = (event: FormEvent) => {
        event.preventDefault();

        if (!isSaving) {
            onSave(name.trim() === '' ? null : name.trim(), minutes);
        }
    };

    return (
        <form
            aria-label={set ? `Change ${set.name}` : 'New free jam'}
            onSubmit={save}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    onCancel();
                }
            }}
            className="paper flex flex-col gap-3 rounded-[4px] bg-free-jam-soft! px-4 py-3 text-ink"
        >
            <label className="flex flex-col gap-1 text-detail font-bold">
                Name
                <input
                    autoFocus
                    value={name}
                    maxLength={60}
                    placeholder="Free jam"
                    onChange={(event) => setName(event.target.value)}
                    className="min-h-11 rounded-[3px] border border-line bg-surface px-2 text-input font-normal text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-ink"
                />
            </label>
            <div className="flex flex-col gap-1">
                <span id="free-jam-length" className="text-detail font-bold">
                    How long
                </span>
                <div role="group" aria-labelledby="free-jam-length" className="flex items-center gap-3">
                    <button
                        type="button"
                        aria-label="5 minutes shorter"
                        disabled={minutes <= freeJamMinutes.least}
                        onClick={() => step(-freeJamMinutes.step)}
                        className={stepper}
                    >
                        <MinusIcon className="size-5" aria-hidden="true" />
                    </button>
                    <output aria-live="polite" className="min-w-16 text-center text-heading font-bold tabular-nums">
                        {minutes} min
                    </output>
                    <button
                        type="button"
                        aria-label="5 minutes longer"
                        disabled={minutes >= freeJamMinutes.most}
                        onClick={() => step(freeJamMinutes.step)}
                        className={stepper}
                    >
                        <PlusIcon className="size-5" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <div className="flex items-center justify-end gap-4">
                <button type="button" onClick={onCancel} className={plainButton}>
                    Cancel
                </button>
                <button type="submit" disabled={isSaving} className={filledButton}>
                    {action}
                </button>
            </div>
        </form>
    );
}

/** The time now, again every 15 seconds: for "4 min left" on stage. */
function useNow(): Date {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 15_000);

        return () => window.clearInterval(timer);
    }, []);

    return now;
}

/**
 * A free jam on stage, at the top of the run sheet: its name, since when, and for the host and
 * admins how long is left of it ("4 min left", "3 min over" in amber; nobody is told when it goes
 * over). The host's tools: Finished, Off stage and Edit.
 */
export function FreeJamOnStage({
    sheet,
    set,
    since,
    onFinished,
    onOffStage,
}: {
    sheet: JamSheet;
    set: FreeJamSet;
    since: string | null;
    onFinished: () => void;
    onOffStage: () => void;
}) {
    const now = useNow();
    const freeJams = useFreeJams(sheet);
    const [isEditing, setIsEditing] = useState(false);
    const canMoveOn = sheet.abilities.move_on;
    const canPlan = sheet.abilities.plan;
    const left = since && seesEstimates(sheet) ? freeJamTimeLeft(set.free_jam.minutes, since, now) : null;
    const word =
        'inline-flex min-h-10 items-center px-1 text-body font-semibold text-ink underline decoration-ink/40 underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

    if (isEditing) {
        return (
            <FreeJamForm
                set={set}
                action="Save"
                isSaving={freeJams.isPending}
                onCancel={() => setIsEditing(false)}
                onSave={(name, minutes) => void freeJams.update(set, name, minutes).then((saved) => saved && setIsEditing(false))}
            />
        );
    }

    return (
        <section aria-label={`On stage: ${set.name}`} className="paper overflow-hidden rounded-[4px] bg-free-jam-soft! px-3 pb-3">
            <div data-theme="night" className="-mx-3 flex min-h-12 items-center gap-2.5 bg-live px-3 py-1.5 text-live-ink">
                <span className="size-2.5 flex-none rounded-full bg-on-air ring-3 ring-on-air/25" aria-hidden="true" />
                <span className="min-w-0 flex-1 leading-snug">
                    <span className="block text-detail opacity-80">Free jam</span>
                    <b className="font-display text-heading">{set.name}</b>
                </span>
            </div>
            <p className="mt-2 text-body">
                {since ? `Since ${clockTime(since)}` : 'On now'}
                {left ? (
                    <>
                        {' · '}
                        <b className={cn('font-semibold', left.isOver && 'text-action-ink')}>{left.words}</b>
                        {` of ${set.free_jam.minutes}`}
                    </>
                ) : null}
            </p>
            {canMoveOn || canPlan ? (
                <div role="group" aria-label={`${set.name}: tools`} className="mt-1 flex flex-wrap gap-x-3">
                    {canMoveOn ? (
                        <button type="button" className={word} onClick={onOffStage}>
                            Off stage
                        </button>
                    ) : null}
                    {canPlan ? (
                        <button type="button" className={word} onClick={() => setIsEditing(true)}>
                            Edit
                        </button>
                    ) : null}
                </div>
            ) : null}
            {canMoveOn ? (
                <button type="button" className={cn(filledButton, 'mt-2 min-h-12 w-full text-heading')} onClick={onFinished}>
                    Finished
                </button>
            ) : null}
        </section>
    );
}

/**
 * A free jam on the jam's sheet, for everyone (mock-up frame 7): a slim lilac card with its name,
 * "About 15 min" and after the night "Played · 18 min". No songs, no sign-up, no place in the order.
 */
export function FreeJamCard({ set }: { set: FreeJamSet }) {
    return (
        <section id={`set-${set.id}`} aria-label={set.name} className="paper scroll-mt-24 rounded-[4px] bg-free-jam-soft! px-4 py-3">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-heading">{set.name}</h2>
                <FreeJamTag />
            </div>
            <p className="text-detail text-muted">{freeJamLength(set)}</p>
        </section>
    );
}
