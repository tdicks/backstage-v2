import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { cameFrom } from '@/components/BackLink';
import { PEOPLE_UNFOLDED, PeopleUnfold, UnfoldChevron } from '@/components/PeopleUnfold';
import { PersonFace } from '@/components/PersonFace';
import { meQueryOptions } from '@/features/auth/queries';
import { cn } from '@/lib/cn';
import { startTime as timeWords } from '@/lib/dates';
import type { Attendance, AttendanceAnswer, JamSheet } from './queries';

export type Going = JamSheet['going'];

/** A few faces beside a count: "(S)(P)(L) 14 going". */
function Faces({ people }: { people: Going['people'] }) {
    if (people.length === 0) {
        return null;
    }

    return (
        <span className="inline-flex" aria-hidden="true">
            {people.slice(0, 3).map(({ person }, index) => (
                <PersonFace
                    key={person.id}
                    name={person.name}
                    photoUrl={person.photo_url}
                    className={cn('size-5 text-tag outline-2 outline-surface', index > 0 && '-ml-1.5')}
                />
            ))}
        </span>
    );
}

/** A jam with no start time goes live at 19:00 (`jams:go-live`). */
const goesLiveAt = '19:00';

function minutesOf(time: string): number {
    const [hours = 0, minutes = 0] = time.split(':').map(Number);

    return hours * 60 + minutes;
}

function timeOf(minutes: number): string {
    const inDay = ((minutes % 1440) + 1440) % 1440;

    return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
}

/**
 * "The start", then every half hour after it until the end (four hours on when there's no end), at
 * most eight choices in all. An end past midnight counts as the next morning.
 */
export function arrivalChoices(start: string | null, end: string | null): { value: string | null; label: string }[] {
    const from = minutesOf((start ?? goesLiveAt).slice(0, 5));
    let until = end === null ? from + 240 : minutesOf(end.slice(0, 5));

    if (until <= from) {
        until += 1440;
    }

    const choices: { value: string | null; label: string }[] = [{ value: null, label: 'The start' }];

    for (let at = from + 30; at < until && choices.length < 8; at += 30) {
        choices.push({ value: timeOf(at), label: timeWords(timeOf(at)) });
    }

    return choices;
}

/** "Arriving around · optional", as chips; the one you said is picked (agreed 2026-12-24). */
function ArrivalChoices({
    arrivingAt,
    start,
    end,
    onPick,
}: {
    arrivingAt: string | null;
    start: string | null;
    end: string | null;
    onPick: (time: string | null) => void;
}) {
    return (
        <div role="group" aria-label="Arriving around" className="flex flex-col gap-1.5 pt-1 pb-1">
            <span className="text-detail font-semibold text-muted">
                Arriving around <span className="font-normal">· optional</span>
            </span>
            <span className="flex flex-wrap gap-1.5">
                {arrivalChoices(start, end).map((choice) => {
                    // Not saying a time means the start, so that one shows picked until another is.
                    const isPicked = choice.value === (arrivingAt?.slice(0, 5) ?? null);

                    return (
                        <button
                            key={choice.label}
                            type="button"
                            aria-pressed={isPicked}
                            onClick={() => onPick(choice.value)}
                            className={cn(
                                'min-h-9 rounded-full border px-3 text-detail font-semibold focus-visible:outline-2 focus-visible:outline-ink',
                                isPicked ? 'border-transparent bg-you-soft text-you-ink' : 'border-line text-ink',
                            )}
                        >
                            {choice.label}
                        </button>
                    );
                })}
            </span>
        </div>
    );
}

/**
 * "Are you going?" is the one thing to do at the top of a jam, so it's the boldest thing until it's
 * answered: Going filled, Not going plain. Answered, it folds to one line with who else is going and a
 * small Change (agreed 2026-12-22, "not an ePOS handheld"). The same on Home's next jam card
 * (agreed 2026-12-23), so answering in either place is the same thing. The faces and count unfold
 * to the names, and past ten "All N going ›" opens Who's going (agreed 2026-12-28).
 */
export function GoingLine({
    jamId,
    from,
    answer: attendance,
    going,
    isFinished,
    canAnswer,
    onChange,
    arrivingAt = null,
    startTime = null,
    endTime = null,
}: {
    jamId: number;
    /** The place you're on, for the back link of a card or Who's going ("‹ Home"). */
    from: string;
    answer: JamSheet['your_attendance'];
    going: Going;
    isFinished: boolean;
    canAnswer: boolean;
    onChange: (answer: AttendanceAnswer) => void;
    /** Roughly when you said you'd arrive, "21:00", and the jam's times to offer choices between. */
    arrivingAt?: string | null;
    startTime?: string | null;
    endTime?: string | null;
}) {
    const [isChanging, setIsChanging] = useState(false);
    // Just said Going: offer the time once, under the folded line. Never required.
    const [isAskingWhen, setIsAskingWhen] = useState(false);
    const whenChoices = (
        <ArrivalChoices
            arrivingAt={arrivingAt}
            start={startTime}
            end={endTime}
            onPick={(time) => {
                setIsAskingWhen(false);
                setIsChanging(false);
                onChange({ status: 'coming', arriving_at: time });
            }}
        />
    );
    const answer = attendance === 'coming' || attendance === 'not_coming' ? attendance : null;
    const { count, people } = going;
    const [isOpen, setIsOpen] = useState(false);
    const unfoldId = useId();
    const { data: me } = useQuery({ ...meQueryOptions(), enabled: isOpen && attendance === 'coming' });
    const word = isFinished ? 'went' : 'going';
    const youOnList = attendance === 'coming' ? { name: me?.name ?? 'You', photoUrl: me?.photo_url ?? null } : null;
    const others =
        count > 0 ? (
            <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={unfoldId}
                onClick={() => setIsOpen(!isOpen)}
                className="-my-1 inline-flex min-h-11 items-center gap-1.5 rounded-[2px] text-detail text-muted focus-visible:outline-2 focus-visible:outline-ink"
            >
                <Faces people={people} />
                {`${count} ${word}`}
                <UnfoldChevron isOpen={isOpen} />
            </button>
        ) : (
            <span className="text-detail text-muted">Nobody’s said yet</span>
        );
    const unfolded = isOpen ? (
        <div className="line-open">
            <PeopleUnfold
                id={unfoldId}
                people={people.map(({ person }) => person)}
                you={youOnList}
                from={from}
                more={
                    count > PEOPLE_UNFOLDED ? (
                        <Link
                            to="/jams/$jamId/going"
                            params={{ jamId }}
                            state={cameFrom(from)}
                            className="flex min-h-11 items-center text-body font-semibold text-ink focus-visible:outline-2 focus-visible:outline-ink"
                        >
                            {`All ${count} ${word} ›`}
                        </Link>
                    ) : null
                }
            />
        </div>
    ) : null;

    if (!canAnswer) {
        return count > 0 ? (
            <>
                <div className="flex min-h-10 items-center border-t border-rule pt-2">{others}</div>
                {unfolded}
            </>
        ) : null;
    }

    if (answer !== null && !isChanging) {
        return (
            <>
                <div
                    className="flex min-h-11 items-center gap-2 border-t border-rule pt-2 text-body whitespace-nowrap"
                    role="group"
                    aria-label="Are you going?"
                >
                    <span className={cn('font-semibold', answer === 'coming' ? 'text-you-ink' : 'text-muted')}>
                        {answer === 'coming' ? (arrivingAt ? `✓ Going · from about ${timeWords(arrivingAt.slice(0, 5))}` : '✓ Going') : 'Not going'}
                    </span>
                    <span className="text-muted" aria-hidden="true">
                        ·
                    </span>
                    {others}
                    <button
                        type="button"
                        onClick={() => setIsChanging(true)}
                        className="ml-auto min-h-10 text-detail text-muted underline decoration-muted/40 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        Change
                    </button>
                </div>
                {unfolded}
                {answer === 'coming' && isAskingWhen ? whenChoices : null}
            </>
        );
    }

    const pick = (status: Attendance) => {
        setIsChanging(false);
        setIsAskingWhen(status === 'coming' && answer !== 'coming');
        onChange({ status });
    };

    return (
        <div className="flex flex-col gap-1.5 border-t border-rule pt-2.5" role="group" aria-label="Are you going?">
            <span className="text-body font-semibold">Are you going?</span>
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
            {answer === 'coming' ? whenChoices : null}
            <span>{others}</span>
            {unfolded}
        </div>
    );
}
