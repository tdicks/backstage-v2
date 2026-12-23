import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { PlannedSetView } from '@/features/sets/PlannedSetView';
import { plannedSetOptions } from '@/features/sets/queries';
import { waitBriefly } from '@/lib/motion';

export const Route = createFileRoute('/_app/sets/$setId')({
    params: {
        parse: ({ setId }) => ({ setId: Number(setId) }),
        stringify: ({ setId }) => ({ setId: String(setId) }),
    },
    loader: ({ context, params }) => waitBriefly(context.queryClient.prefetchQuery(plannedSetOptions(params.setId))),
    component: PlannedSetPage,
});

function PlannedSetPage() {
    const { setId } = Route.useParams();

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/sets" label="Sets" />
            <PlannedSetView key={setId} setId={setId} />
        </div>
    );
}
