import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ExampleSheet } from '@/features/sheet/ExampleSheet';
import { JamCalendar } from '@/features/sheet/JamCalendar';
import { JamList, jamAnchor } from '@/features/sheet/JamList';
import type { JamSummary } from '@/features/sheet/queries';
import { useIsLaptop } from '@/lib/useIsLaptop';
import { jamsQueryOptions } from '@/features/sheet/queries';

export const Route = createFileRoute('/_app/jams/')({
    // "3 more" on the finished jams stays open when you come back (agreed 2026-12-23).
    validateSearch: (search: Record<string, unknown>): { finished?: 'all' } => (search.finished === 'all' ? { finished: 'all' } : {}),
    loader: ({ context }) => context.queryClient.ensureQueryData(jamsQueryOptions()),
    component: JamsPage,
});

function JamsPage() {
    const {
        data: { jams, canAddJam },
    } = useSuspenseQuery(jamsQueryOptions());
    const { finished } = Route.useSearch();
    const navigate = Route.useNavigate();
    const isLaptop = useIsLaptop();
    const showAllFinished = () => void navigate({ search: { finished: 'all' }, replace: true, resetScroll: false });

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
        // the calendar on the left, staying in view, and the jams on the right.
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start lg:gap-x-8">
            <h1 className="text-title text-desk-ink lg:col-start-1">Jams</h1>
            {isLaptop && jams.length > 0 ? (
                <div className="lg:sticky lg:top-4 lg:col-start-1 lg:row-start-2">
                    <JamCalendar jams={jams} onPick={goTo} />
                </div>
            ) : null}
            {jams.length > 0 || canAddJam ? (
                <div className="lg:col-start-2 lg:row-span-2 lg:row-start-2">
                    <JamList jams={jams} canAddJam={canAddJam} showAllFinished={finished === 'all'} onShowAllFinished={showAllFinished} />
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
