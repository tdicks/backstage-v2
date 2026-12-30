import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { BackLink } from '@/components/BackLink';
import { setPlayingQueryOptions } from '@/features/sets/queries';
import { WhosPlayingView } from '@/features/sets/WhosPlayingView';

export const Route = createFileRoute('/_app/sets/$setId_/playing')({
    params: {
        parse: ({ setId }) => ({ setId: Number(setId) }),
        stringify: ({ setId }) => ({ setId: String(setId) }),
    },
    // The part lives in the address, so coming back from someone's card keeps it.
    validateSearch: (search: Record<string, unknown>): { part?: string } =>
        typeof search.part === 'string' && search.part !== '' ? { part: search.part } : {},
    loader: ({ context, params }) => context.queryClient.ensureQueryData(setPlayingQueryOptions(params.setId)),
    component: WhosPlayingPage,
});

/** Who's playing: a page of the set, opened from "All N playing ›". */
function WhosPlayingPage() {
    useTitle('Who’s playing');
    const { setId } = Route.useParams();
    const { part } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/sets" label="Sets" />
            <h1 className="text-title text-desk-ink">Who’s playing</h1>
            <WhosPlayingView
                setId={setId}
                part={part ?? null}
                onPart={(next) => void navigate({ search: next === null ? {} : { part: next }, replace: true })}
            />
        </div>
    );
}
