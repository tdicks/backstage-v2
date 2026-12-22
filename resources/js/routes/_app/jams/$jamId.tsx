import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { BackLink } from '@/components/BackLink';
import { JamSheetView } from '@/features/sheet/JamSheetView';
import { jamQueryOptions } from '@/features/sheet/queries';
import { cn } from '@/lib/cn';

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
    const { data: sheet } = useQuery(jamQueryOptions(jamId));

    return (
        // On the jam's day the Now strip sits beside the sheet on a wide screen.
        <div className={cn('mx-auto flex w-full max-w-[45rem] flex-col gap-3', sheet?.tonight && 'lg:max-w-5xl')}>
            <BackLink to="/jams" label="Jams" />
            <JamSheetView jamId={jamId} />
        </div>
    );
}
