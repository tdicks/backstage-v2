import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { BackLink } from '@/components/BackLink';
import { jamGoingQueryOptions } from '@/features/sheet/queries';
import { WhosGoingView } from '@/features/sheet/WhosGoingView';

export const Route = createFileRoute('/_app/jams/$jamId_/going')({
    params: { parse: ({ jamId }) => ({ jamId: Number(jamId) }), stringify: ({ jamId }) => ({ jamId: String(jamId) }) },
    // The part lives in the address, so coming back from someone's card keeps it.
    validateSearch: (search: Record<string, unknown>): { part?: string } =>
        typeof search.part === 'string' && search.part !== '' ? { part: search.part } : {},
    loader: ({ context, params }) => context.queryClient.ensureQueryData(jamGoingQueryOptions(params.jamId)),
    component: WhosGoingPage,
});

/** Who's going: a page of the jam, opened from "All N going ›". */
function WhosGoingPage() {
    useTitle('Who’s going');
    const { jamId } = Route.useParams();
    const { part } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        // On a laptop two columns (agreed 2026-12-30, board Q of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu):
        // the jam and which parts on the left, the people in two columns on the right.
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:grid lg:max-w-none lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
            <div className="flex flex-col gap-3 lg:col-start-1">
                <BackLink to="/jams" label="Jams" />
                <h1 className="text-title text-desk-ink">Who’s going</h1>
            </div>
            <WhosGoingView jamId={jamId} part={part ?? null} onPart={(next) => void navigate({ search: next === null ? {} : { part: next }, replace: true })} />
        </div>
    );
}
