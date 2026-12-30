import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ExampleSheet } from '@/features/sheet/ExampleSheet';
import { JamList } from '@/features/sheet/JamList';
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

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:max-w-none">
            <h1 className="text-title text-desk-ink">Jams</h1>
            {jams.length > 0 || canAddJam ? (
                <JamList
                    jams={jams}
                    canAddJam={canAddJam}
                    showAllFinished={finished === 'all'}
                    onShowAllFinished={() => void navigate({ search: { finished: 'all' }, replace: true, resetScroll: false })}
                />
            ) : (
                <>
                    <p className="text-body text-desk-muted">No jams yet. Here's how a sheet works in the meantime.</p>
                    <ExampleSheet />
                </>
            )}
        </div>
    );
}
