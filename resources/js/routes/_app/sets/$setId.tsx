import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { useQuery } from '@tanstack/react-query';
import { SetPageView } from '@/features/sets/SetPageView';
import { plannedSetOptions } from '@/features/sets/queries';
import { waitBriefly } from '@/lib/motion';

export const Route = createFileRoute('/_app/sets/$setId')({
    params: {
        parse: ({ setId }) => ({ setId: Number(setId) }),
        stringify: ({ setId }) => ({ setId: String(setId) }),
    },
    loader: ({ context, params }) => waitBriefly(context.queryClient.prefetchQuery(plannedSetOptions(params.setId))),
    component: SetPage,
});

/**
 * Every set's own page; back goes to where it was opened from, or Sets. On a laptop it's two columns
 * (agreed 2026-12-30, board J of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu): the set on the
 * left, its songs on the right. The set's parts step aside (`contents`) into this grid; the second
 * row takes any spare height, so the songs can run long without spreading the left column out.
 */
function SetPage() {
    const { setId } = Route.useParams();
    useTitle(useQuery(plannedSetOptions(setId)).data?.sets[0]?.name);

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:grid lg:max-w-none lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
            <SetPageView key={setId} setId={setId} />
        </div>
    );
}
