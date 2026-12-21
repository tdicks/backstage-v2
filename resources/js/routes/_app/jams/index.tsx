import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ExampleSheet } from '@/features/sheet/ExampleSheet';
import { JamList } from '@/features/sheet/JamList';
import { jamsQueryOptions } from '@/features/sheet/queries';

export const Route = createFileRoute('/_app/jams/')({
    loader: ({ context }) => context.queryClient.ensureQueryData(jamsQueryOptions()),
    component: JamsPage,
});

function JamsPage() {
    const {
        data: { jams, canAddJam },
    } = useSuspenseQuery(jamsQueryOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <h1 className="font-display text-3xl font-bold text-desk-ink">Jams</h1>
            {jams.length > 0 || canAddJam ? (
                <JamList jams={jams} canAddJam={canAddJam} />
            ) : (
                <>
                    <p className="text-desk-muted">No jams yet. Here's how a sheet works in the meantime.</p>
                    <ExampleSheet />
                </>
            )}
        </div>
    );
}
