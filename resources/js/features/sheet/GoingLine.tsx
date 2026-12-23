import { useState } from 'react';
import { initialsOf } from '@/components/PersonChip';
import { cn } from '@/lib/cn';
import type { Attendance, JamSheet } from './queries';

export type Going = JamSheet['going'];

/** A few faces beside a count: "(S)(P)(L) 14 going". */
function Faces({ people }: { people: Going['faces'] }) {
    if (people.length === 0) {
        return null;
    }

    return (
        <span className="inline-flex" aria-hidden="true">
            {people.map((person, index) => (
                <span
                    key={person.id}
                    className={cn(
                        'grid size-5 place-items-center rounded-full bg-others text-[10px] font-bold text-white outline-2 outline-surface',
                        index > 0 && '-ml-1.5',
                    )}
                >
                    {initialsOf(person.name)}
                </span>
            ))}
        </span>
    );
}

/**
 * "Are you going?" is the one thing to do at the top of a jam, so it's the boldest thing until it's
 * answered: Going filled, Not going plain. Answered, it folds to one line with who else is going and a
 * small Change (agreed 2026-12-22, "not an ePOS handheld"). The same on Home's next jam card
 * (agreed 2026-12-23), so answering in either place is the same thing.
 */
export function GoingLine({
    answer: attendance,
    going,
    isFinished,
    canAnswer,
    onChange,
}: {
    answer: JamSheet['your_attendance'];
    going: Going;
    isFinished: boolean;
    canAnswer: boolean;
    onChange: (status: Attendance) => void;
}) {
    const [isChanging, setIsChanging] = useState(false);
    const answer = attendance === 'coming' || attendance === 'not_coming' ? attendance : null;
    const { count, faces } = going;
    const others = (
        <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <Faces people={faces} />
            {count > 0 ? `${count} ${isFinished ? 'went' : 'going'}` : 'Nobody’s said yet'}
        </span>
    );

    if (!canAnswer) {
        return count > 0 ? <div className="flex min-h-10 items-center border-t border-rule pt-2">{others}</div> : null;
    }

    if (answer !== null && !isChanging) {
        return (
            <div
                className="flex min-h-11 items-center gap-2 border-t border-rule pt-2 text-[13.5px] whitespace-nowrap"
                role="group"
                aria-label="Are you going?"
            >
                <span className={cn('font-semibold', answer === 'coming' ? 'text-you-ink' : 'text-muted')}>
                    {answer === 'coming' ? '✓ Going' : 'Not going'}
                </span>
                <span className="text-muted" aria-hidden="true">
                    ·
                </span>
                {others}
                <button
                    type="button"
                    onClick={() => setIsChanging(true)}
                    className="ml-auto min-h-10 text-[13px] text-muted underline decoration-muted/40 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink"
                >
                    Change
                </button>
            </div>
        );
    }

    const pick = (status: Attendance) => {
        setIsChanging(false);
        onChange(status);
    };

    return (
        <div className="flex flex-col gap-1.5 border-t border-rule pt-2.5" role="group" aria-label="Are you going?">
            <span className="text-[15px] font-semibold">Are you going?</span>
            <span className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    aria-pressed={answer === 'coming'}
                    onClick={() => pick('coming')}
                    className="min-h-11 rounded-[4px] bg-action px-5 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                    Going
                </button>
                <button
                    type="button"
                    aria-pressed={answer === 'not_coming'}
                    onClick={() => pick('not_coming')}
                    className="min-h-11 px-3 font-semibold text-ink focus-visible:outline-2 focus-visible:outline-ink"
                >
                    Not going
                </button>
            </span>
            {others}
        </div>
    );
}
