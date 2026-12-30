import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { useQuery } from '@tanstack/react-query';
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
    useTitle(useQuery(songPageOptions(songId)).data?.title);

    // On a laptop two columns (agreed 2026-12-30, board K of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu):
    // the song on the left, what you play, who knows it and its sets on the right. The last row takes any
    // spare height, so a long right column doesn't spread the left one out.
    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:grid lg:max-w-none lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
            <div className="lg:col-start-1">
                <BackLink to="/songbook" label="Songbook" />
            </div>
            <SongPageView songId={songId} />
        </div>
    );
}
