import { keepPreviousData, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SearchBox } from '@/components/SearchBox';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { ExampleSheet } from '@/features/sheet/ExampleSheet';
import { JamCalendar } from '@/features/sheet/JamCalendar';
import { JamList, jamAnchor } from '@/features/sheet/JamList';
import type { JamSummary } from '@/features/sheet/queries';
import { useIsLaptop } from '@/lib/useIsLaptop';
import { jamsQueryOptions } from '@/features/sheet/queries';

export const Route = createFileRoute('/_app/jams/')({
    // "3 more" on the finished jams stays open when you come back (agreed 2026-12-23).
    // What was typed stays when you come back, as on Sets.
    validateSearch: (search: Record<string, unknown>): { finished?: 'all'; q?: string } => ({
        ...(search.finished === 'all' ? { finished: 'all' } : {}),
        ...(typeof search.q === 'string' && search.q.trim() !== '' ? { q: search.q } : {}),
    }),
    loader: ({ context }) => context.queryClient.ensureQueryData(jamsQueryOptions()),
    component: JamsPage,
});

function JamsPage() {
    useTitle('Jams');
    const {
        data: { jams: everyJam, canAddJam },
    } = useSuspenseQuery(jamsQueryOptions());
    const { finished, q = '' } = Route.useSearch();
    const navigate = Route.useNavigate();
    const isLaptop = useIsLaptop();
    const showAllFinished = () => void navigate({ search: (current) => ({ ...current, finished: 'all' }), replace: true, resetScroll: false });
    const [typed, setTyped] = useState(q);
    const search = useDebouncedValue(typed.trim());
    const type = (next: string) => {
        setTyped(next);
        void navigate({ search: (current) => ({ ...current, q: next.trim() === '' ? undefined : next.trim() }), replace: true, resetScroll: false });
    };
    const isFinding = search !== '';
    const { data: found } = useQuery({ ...jamsQueryOptions(search), enabled: isFinding, placeholderData: keepPreviousData });
    const jams = isFinding ? (found?.jams ?? []) : everyJam;

    /** From the calendar: to the jam's card or finished row, ringed a moment, showing all finished jams if it's among those folded away. */
    const goTo = (jam: JamSummary) => {
        if (document.getElementById(jamAnchor(jam.id)) === null) {
            showAllFinished();
        }

        const arrive = (tries: number) => {
            const target = document.getElementById(jamAnchor(jam.id));

            if (target === null) {
                if (tries > 0) {
                    requestAnimationFrame(() => arrive(tries - 1));
                }

                return;
            }

            target.classList.remove('set-arrived');
            void target.offsetWidth;
            target.classList.add('set-arrived');
            target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        };
        arrive(30);
    };

    return (
        // On a laptop a third and two thirds (agreed 2026-12-30, board T1 of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu):
        // the calendar on the left, staying in view, and the jams on the right, level with the title as on Sets (issue #6): -mt-4 takes up the month heading's own margin and 44px row.
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
            <h1 className="text-title text-desk-ink lg:col-start-1">Jams</h1>
            {everyJam.length > 0 ? (
                // Find, then the calendar of what's shown: only the days of jams found stay marked (board T3).
                <div className="flex flex-col gap-3 lg:sticky lg:top-4 lg:col-start-1 lg:row-start-2">
                    <SearchBox label="Find a jam" value={typed} onChange={type} placeholder="Find a jam, set or song" />
                    {isFinding && found !== undefined ? (
                        <p className="px-1 text-detail text-desk-muted" role="status">
                            {foundSay(found.jams, search)}
                            {isLaptop && found.jams.length > 0 ? ' Only their days stay marked on the calendar.' : null}
                        </p>
                    ) : null}
                    {isLaptop && jams.length > 0 ? <JamCalendar key={search} jams={jams} onPick={goTo} /> : null}
                </div>
            ) : null}
            {everyJam.length > 0 || canAddJam ? (
                <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:-mt-4">
                    <JamList
                        jams={jams}
                        canAddJam={canAddJam && !isFinding}
                        showAllFinished={finished === 'all'}
                        onShowAllFinished={showAllFinished}
                        search={isFinding ? search : ''}
                    />
                </div>
            ) : (
                <>
                    <p className="text-body text-desk-muted">No jams yet. Here's how a sheet works in the meantime.</p>
                    <ExampleSheet />
                </>
            )}
        </div>
    );
}

/** "2 jams match “blues”: 1 coming up, 1 finished." */
function foundSay(jams: readonly JamSummary[], search: string): string {
    if (jams.length === 0) {
        return `No jams match “${search}”.`;
    }

    const count = (status: JamSummary['status']) => jams.filter((jam) => jam.status === status).length;
    const parts = [
        [count('in_session'), 'on now'],
        [count('upcoming'), 'coming up'],
        [count('finished'), 'finished'],
    ]
        .filter(([n]) => Number(n) > 0)
        .map(([n, said]) => `${n} ${said}`);

    return `${jams.length === 1 ? '1 jam matches' : `${jams.length} jams match`} “${search}”: ${parts.join(', ')}.`;
}
