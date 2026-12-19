import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronLeftIcon } from '@heroicons/react/20/solid';
import { JamSheetView } from '@/features/sheet/JamSheetView';
import { jamQueryOptions } from '@/features/sheet/queries';

export const Route = createFileRoute('/_app/jams/$jamId')({
    params: {
        parse: ({ jamId }) => ({ jamId: Number(jamId) }),
        stringify: ({ jamId }) => ({ jamId: String(jamId) }),
    },
    loader: ({ context, params }) => context.queryClient.ensureQueryData(jamQueryOptions(params.jamId)),
    component: JamPage,
});

function JamPage() {
    const { jamId } = Route.useParams();

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <Link
                to="/jams"
                className="-ml-1 inline-flex min-h-11 items-center gap-0.5 self-start text-sm font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                <ChevronLeftIcon className="size-5" aria-hidden="true" />
                Jams
            </Link>
            <JamSheetView jamId={jamId} />
        </div>
    );
}
