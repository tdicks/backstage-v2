import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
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
            <BackLink to="/songbook" label="Songbook" />
            <SongPageView songId={songId} />
        </div>
    );
}
