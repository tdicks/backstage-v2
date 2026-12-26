import { UserGroupIcon, UserIcon } from '@heroicons/react/24/outline';
import { Fragment, useState } from 'react';
import { Fact } from './Fact';
import { PersonLink } from './PersonLink';

/** `personId` opens their card when the line links names; former members have none. */
export type Runner = { id: number | string; name: string; isYou?: boolean; personId?: number };

const SHOWN = 3;

function Name({ runner, linkFrom }: { runner: Runner; linkFrom?: string }) {
    if (linkFrom !== undefined && !runner.isYou && runner.personId !== undefined) {
        return (
            <PersonLink personId={runner.personId} from={linkFrom}>
                {runner.name}
            </PersonLink>
        );
    }

    return <b className={runner.isYou ? 'font-semibold text-you-ink' : 'font-semibold text-ink'}>{runner.isYou ? 'you' : runner.name}</b>;
}

/**
 * "Your set, with Jo and Sam" or "Priya's set, with you, Jo, Sam and 4 more": who runs a set in
 * one line, names in bold (agreed 2026-12-21, mock-up https://claude.ai/artifact/1y4fD6Dp5hB5dHNt47wWzh).
 * After three collaborators the rest fold into "N more", which opens them when `canExpand`. The
 * person icon (people, with collaborators) marks it as who runs the set (agreed 2026-12-23). With
 * `linkFrom`, names open their cards (agreed 2026-12-26): only where nothing else claims the tap, so
 * not on a folded card, which unfolds wherever it's tapped. "you" stays plain.
 */
export function WhoRuns({
    owner,
    collaborators = [],
    canExpand = true,
    linkFrom,
}: {
    owner: Runner;
    collaborators?: Runner[];
    canExpand?: boolean;
    /** The place you're on ("Friday jam"), for the card's back link. Without it, names are plain. */
    linkFrom?: string;
}) {
    const [isOpen, setIsOpen] = useState(false);
    // You come first among the collaborators, so you can find yourself.
    const sorted = [...collaborators.filter((runner) => runner.isYou), ...collaborators.filter((runner) => !runner.isYou)];
    const folds = sorted.length > SHOWN + 1 && !isOpen;
    const shown = folds ? sorted.slice(0, SHOWN) : sorted;
    const hidden = sorted.length - shown.length;

    return (
        <Fact Icon={sorted.length > 0 ? UserGroupIcon : UserIcon} className="text-muted">
            {owner.isYou ? (
                <b className="font-semibold text-you-ink">Your set</b>
            ) : (
                <>
                    <Name runner={owner} linkFrom={linkFrom} />
                    ’s set
                </>
            )}
            {sorted.length > 0 ? ', with ' : null}
            {shown.map((runner, index) => (
                <Fragment key={runner.id}>
                    {index > 0 ? (index === shown.length - 1 && hidden === 0 ? ' and ' : ', ') : null}
                    <Name runner={runner} linkFrom={linkFrom} />
                </Fragment>
            ))}
            {hidden > 0 ? (
                <>
                    {' and '}
                    {canExpand ? (
                        <button
                            type="button"
                            onClick={() => setIsOpen(true)}
                            className="font-semibold text-action-ink underline decoration-muted/45 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink"
                        >
                            {hidden} more
                        </button>
                    ) : (
                        <span className="font-semibold">{hidden} more</span>
                    )}
                </>
            ) : null}
        </Fact>
    );
}
