import { CheckIcon, UserIcon } from '@heroicons/react/20/solid';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/cn';

/**
 * - you: always "You" and never your own initials, so you spot yourself: your photo in a blue
 *   ring when you have one (agreed 2026-12-26), else a person icon
 * - someone: a person with an account
 * - guest: no account yet (dashed outline and a "guest" tag)
 * - former: someone who deleted their account, shown anonymised
 */
export type PersonKind = 'you' | 'someone' | 'guest' | 'former';

export type Attendance = 'coming' | 'checked-in' | 'not-coming';

const chipStyles = cva('inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-body whitespace-nowrap', {
    variants: {
        kind: {
            you: 'border-transparent bg-you-soft font-semibold text-you-ink',
            someone: 'border-transparent bg-others-soft font-semibold text-others-ink',
            guest: 'border-dashed border-others bg-transparent font-semibold text-others-ink',
            former: 'border-transparent bg-page font-medium text-muted italic',
        },
        notComing: { true: 'line-through opacity-65', false: '' },
    },
});

const avatarStyles: Record<PersonKind, string> = {
    you: 'bg-you text-white',
    someone: 'bg-others text-white',
    guest: 'bg-others-soft text-others-ink',
    former: 'bg-line text-muted',
};

const attendanceWords: Record<Attendance, string> = {
    coming: 'Going',
    'checked-in': 'Checked in',
    'not-coming': 'Not going',
};

/** Up to two initials from a name: "Priya Shah" → "PS". */
export function initialsOf(name: string): string {
    return name
        .trim()
        .split(/\s+/)
        .map((word) => word.charAt(0))
        .join('')
        .slice(0, 2)
        .toUpperCase();
}

export type PersonChipProps = {
    kind: PersonKind;
    /** Ignored for "you" and "former", which have fixed labels. */
    name?: string;
    /** Their photo, shown in place of initials (agreed 2026-12-26). Never for guests or former members. */
    photoUrl?: string | null;
    attendance?: Attendance;
    /** Going but not here yet: outlined, on the paper, rather than filled (agreed 2026-12-27). Not for "you". */
    isNotHere?: boolean;
    className?: string;
};

/** A person, wherever one appears: set headers, who's coming, the door view, Who's playing?. */
export function PersonChip({ kind, name, photoUrl, attendance, isNotHere = false, className }: PersonChipProps) {
    const label = kind === 'you' ? 'You' : kind === 'former' ? 'Former member' : (name ?? 'Someone');
    const photo = kind === 'you' || kind === 'someone' ? photoUrl : null;
    const isOutlined = isNotHere && kind !== 'you';
    const attendanceTone = attendance === 'not-coming' ? 'text-problem-ink' : kind === 'you' ? 'text-you-ink' : 'text-others-ink';

    return (
        <span className="inline-flex max-w-full items-center gap-2">
            <span className={cn(chipStyles({ kind, notComing: attendance === 'not-coming' }), isOutlined && 'border-line bg-transparent text-ink', className)}>
                <span
                    className={cn(
                        'grid size-6.5 shrink-0 place-items-center overflow-hidden rounded-full text-tag font-bold not-italic',
                        isOutlined ? 'bg-line text-ink' : avatarStyles[kind],
                        photo && kind === 'you' && 'ring-2 ring-you',
                    )}
                    aria-hidden="true"
                >
                    {photo ? (
                        <img src={photo} alt="" className="size-full object-cover" draggable={false} />
                    ) : kind === 'you' ? (
                        <UserIcon className="size-4" />
                    ) : kind === 'former' ? (
                        '?'
                    ) : (
                        initialsOf(label)
                    )}
                </span>
                <span className="truncate">{label}</span>
                {kind === 'guest' ? <span className="text-tag opacity-80">guest</span> : null}
            </span>
            {attendance ? (
                <span className={cn('inline-flex items-center gap-1 text-tag', attendanceTone)}>
                    {attendance === 'checked-in' ? <CheckIcon className="size-3.5" aria-hidden="true" /> : null}
                    {attendanceWords[attendance]}
                </span>
            ) : null}
        </span>
    );
}
