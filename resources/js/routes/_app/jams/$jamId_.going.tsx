import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { jamGoingQueryOptions } from '@/features/sheet/queries';
import { WhosGoingView } from '@/features/sheet/WhosGoingView';

export const Route = createFileRoute('/_app/jams/$jamId_/going')({
    params: {
        parse: ({ jamId }) => ({ jamId: Number(jamId) }),
        stringify: ({ jamId }) => ({ jamId: String(jamId) }),
    },
    // The part lives in the address, so coming back from someone's card keeps it.
    validateSearch: (search: Record<string, unknown>): { part?: string } =>
        typeof search.part === 'string' && search.part !== '' ? { part: search.part } : {},
    loader: ({ context, params }) => context.queryClient.ensureQueryData(jamGoingQueryOptions(params.jamId)),
    component: WhosGoingPage,
});

/** Who's going: a page of the jam, opened from "All N going ›". */
function WhosGoingPage() {
    const { jamId } = Route.useParams();
    const { part } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/jams" label="Jams" />
            <h1 className="text-title text-desk-ink">Who’s going</h1>
            <WhosGoingView jamId={jamId} part={part ?? null} onPart={(next) => void navigate({ search: next === null ? {} : { part: next }, replace: true })} />
        </div>
    );
}
