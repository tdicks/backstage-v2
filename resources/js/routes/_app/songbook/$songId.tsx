import { ChevronLeftIcon } from '@heroicons/react/20/solid';
import { createFileRoute, Link } from '@tanstack/react-router';
import { songPageOptions } from '@/features/songbook/queries';
import { SongPageView } from '@/features/songbook/SongPageView';

export const Route = createFileRoute('/_app/songbook/$songId')({
    params: {
        parse: ({ songId }) => ({ songId: Number(songId) }),
        stringify: ({ songId }) => ({ songId: String(songId) }),
    },
    loader: ({ context, params }) => context.queryClient.ensureQueryData(songPageOptions(params.songId)),
    component: SongPage,
});

function SongPage() {
    const { songId } = Route.useParams();

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <Link
                to="/songbook"
                className="-ml-1 inline-flex min-h-11 items-center gap-0.5 self-start text-sm font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                <ChevronLeftIcon className="size-5" aria-hidden="true" />
                Songbook
            </Link>
            <SongPageView songId={songId} />
        </div>
    );
}
