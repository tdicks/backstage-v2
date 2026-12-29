import { useLocation, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { useEffect, useId, type ReactNode } from 'react';
import { filledButton } from '@/components/buttons';
import { ApiError } from '@/lib/api/client';

export const CANT_REACH_WORDS = 'The signal is too weak to load this page. This page loads by itself when the signal’s back.';

/** The red note for a page that can't show: what's wrong, and what happens next. */
export function TroubleNote({ title, words, children }: { title: string; words: string; children?: ReactNode }) {
    const id = useId();

    return (
        <section aria-labelledby={id} className="flex flex-col gap-3 rounded-[4px] bg-problem-soft px-4 py-4 text-problem-ink shadow-(--note-shadow)">
            <h2 id={id} className="text-body font-semibold">
                {title}
            </h2>
            <p className="text-body">{words}</p>
            {children}
        </section>
    );
}

export const placeNames: Record<string, string | undefined> = { jams: 'Jams', sets: 'Sets', songbook: 'Songbook', you: 'You' };

/**
 * Whether a page failed for want of signal: the browser says it's offline, or a request or the
 * page's code never reached the server. An answer from the server (an ApiError) is something else.
 */
export function isConnectionTrouble(error: unknown, isOnline = navigator.onLine): boolean {
    if (error instanceof ApiError) {
        return false;
    }

    return !isOnline || (error instanceof TypeError && /fetch|load|import|network/i.test(error.message));
}

/**
 * What a page shows when it can't open (agreed 2026-12-29, mock-up
 * https://claude.ai/artifact/TqCT7ca3aLhtPZdEZoj88R), never a blank page: the place's heading and a
 * red note with Try again. For want of signal it tries again by itself once the signal's back.
 */
export function PageTrouble({ error, reset }: ErrorComponentProps) {
    const router = useRouter();
    const { pathname } = useLocation();
    const isConnection = isConnectionTrouble(error);
    const isGone = error instanceof ApiError && error.status === 404;
    const place = placeNames[pathname.split('/')[1] ?? ''] ?? 'Home';

    const tryAgain = () => {
        reset();
        void router.invalidate();
    };

    useEffect(() => {
        if (!isConnection) {
            return;
        }

        const onOnline = () => {
            reset();
            void router.invalidate();
        };
        window.addEventListener('online', onOnline);

        return () => window.removeEventListener('online', onOnline);
    }, [isConnection, reset, router]);

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-4">
            <h1 className="text-title text-desk-ink">{place}</h1>
            {isGone ? (
                <TroubleNote title="This page isn’t here" words="What was here may have been deleted, or the link is wrong." />
            ) : (
                <TroubleNote
                    title={isConnection ? 'Can’t reach Backstage' : 'This page didn’t open'}
                    words={isConnection ? CANT_REACH_WORDS : 'Something went wrong on our side. Try again, or come back to this page later.'}
                >
                    <div className="flex justify-end">
                        <button type="button" onClick={tryAgain} className={filledButton}>
                            Try again
                        </button>
                    </div>
                </TroubleNote>
            )}
            {isConnection ? <p className="text-detail text-desk-muted">Pages you’ve already opened still show what you last saw.</p> : null}
        </div>
    );
}
