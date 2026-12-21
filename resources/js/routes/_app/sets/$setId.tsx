import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronLeftIcon } from '@heroicons/react/20/solid';
import { PlannedSetView } from '@/features/sets/PlannedSetView';

export const Route = createFileRoute('/_app/sets/$setId')({
    params: {
        parse: ({ setId }) => ({ setId: Number(setId) }),
        stringify: ({ setId }) => ({ setId: String(setId) }),
    },
    component: PlannedSetPage,
});

function PlannedSetPage() {
    const { setId } = Route.useParams();

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <Link
                to="/sets"
                className="-ml-1 inline-flex min-h-11 items-center gap-0.5 self-start text-sm font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                <ChevronLeftIcon className="size-5" aria-hidden="true" />
                Sets
            </Link>
            <PlannedSetView key={setId} setId={setId} />
        </div>
    );
}
