import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { filledButton, plainButton } from '@/components/buttons';
import { meQueryOptions } from '@/features/auth/queries';
import { cn } from '@/lib/cn';
import { useSeenTips, useSetTips } from './queries';
import { noThanksReply, pageTips, tipsQuestion, type TipPage } from './tips';

/** The purple hint note the tips sit on (agreed 2026-12-29): one filled button, the rest plain words. */
function TipNote({ children, count, actions }: { children: ReactNode; count?: string; actions: ReactNode }) {
    return (
        <div role="note" aria-label="Tip" className="rounded-[6px] border-[1.5px] border-dashed border-hint bg-hint-soft px-4 pt-3 pb-1 text-ink">
            <p className="text-body">{children}</p>
            <div className="mt-1 flex flex-wrap items-center justify-end gap-1">
                {count ? <span className="mr-auto text-detail text-hint-ink">{count}</span> : null}
                {actions}
            </div>
        </div>
    );
}

/**
 * A page's intro tips (agreed 2026-12-29, mock-up https://claude.ai/artifact/D8EP6yKQvtgkDhha6fMUha):
 * `note` goes under the page's title and `button` beside it. With tips on, a page shows its tips the
 * first time it's opened, one at a time; putting them away (or reading to the end) marks the page as
 * seen. The question mark brings them back whenever, while tips are on: with tips off there's no
 * question mark either (user decision 2026-12-31). Home asks first whether you'd like tips at all.
 * `isPaused` keeps the tips from showing by themselves, e.g. on a jam while the jam is on.
 */
export function usePageTips(page: TipPage, { isPaused = false }: { isPaused?: boolean } = {}): { button: ReactNode; note: ReactNode } {
    const { data: me } = useQuery({ ...meQueryOptions(), enabled: false });
    const setTips = useSetTips();
    const seenTips = useSeenTips();
    const [opened, setOpened] = useState<number | null>(null);
    const [isPutAway, setIsPutAway] = useState(false);
    const [saidNo, setSaidNo] = useState(false);
    const tips = pageTips[page];

    const isAsking = page === 'home' && me?.tips === null;
    const showsByItself = me?.tips === true && !me.tips_seen.includes(page) && !isPaused && !isPutAway;
    const index = opened ?? (showsByItself ? 0 : null);

    const putAway = () => {
        if (showsByItself) {
            seenTips.mutate(page);
        }
        setIsPutAway(true);
        setOpened(null);
    };

    const button =
        me && me.tips !== false && !isAsking && !saidNo && index === null ? (
            <button
                type="button"
                onClick={() => setOpened(0)}
                aria-label="Tips for this page"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full border-[1.5px] border-desk-ink/55 text-detail font-bold text-desk-ink">
                    ?
                </span>
            </button>
        ) : null;

    let note: ReactNode = null;

    if (isAsking) {
        note = (
            <TipNote
                actions={
                    <>
                        <button
                            type="button"
                            onClick={() => {
                                setSaidNo(true);
                                setTips.mutate(false);
                            }}
                            className={plainButton}
                        >
                            No thanks
                        </button>
                        <button type="button" onClick={() => setTips.mutate(true)} className={filledButton}>
                            Yes please
                        </button>
                    </>
                }
            >
                <b className="font-semibold">{tipsQuestion}</b>
            </TipNote>
        );
    } else if (saidNo) {
        note = (
            <TipNote
                actions={
                    <button type="button" onClick={() => setSaidNo(false)} className={filledButton}>
                        Got it
                    </button>
                }
            >
                {noThanksReply}
            </TipNote>
        );
    } else if (index !== null) {
        const isLast = index === tips.length - 1;
        note = (
            <TipNote
                count={tips.length > 1 ? `${index + 1} of ${tips.length}` : undefined}
                actions={
                    isLast ? (
                        <button type="button" onClick={putAway} className={filledButton}>
                            Got it
                        </button>
                    ) : (
                        <>
                            <button type="button" onClick={putAway} className={plainButton}>
                                Got it
                            </button>
                            <button type="button" onClick={() => setOpened(index + 1)} className={filledButton}>
                                Next
                            </button>
                        </>
                    )
                }
            >
                {tips[index]}
            </TipNote>
        );
    }

    return { button, note };
}

/** A page title with its tips' question mark beside it. */
export function TitleWithTips({ children, button, className }: { children: ReactNode; button: ReactNode; className?: string }) {
    return (
        <div className={cn('flex items-center gap-1', className)}>
            {children}
            {button}
        </div>
    );
}
