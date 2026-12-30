import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { useQuery } from '@tanstack/react-query';
import { BackLink } from '@/components/BackLink';
import { personCardQueryOptions } from '@/features/people/queries';
import { PersonCardView } from '@/features/people/PersonCardView';

export const Route = createFileRoute('/_app/people/$personId')({
    params: {
        parse: ({ personId }) => ({ personId: Number(personId) }),
        stringify: ({ personId }) => ({ personId: String(personId) }),
    },
    loader: ({ context, params }) => context.queryClient.ensureQueryData(personCardQueryOptions(params.personId)),
    component: PersonPage,
});

/** A person's card: a page, because › opens a page. Back goes wherever you came from. */
function PersonPage() {
    const { personId } = Route.useParams();
    useTitle(useQuery(personCardQueryOptions(personId)).data?.name);

    // On a laptop two columns (agreed 2026-12-30, board L of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu):
    // their card on the left, the sets they're on to the right.
    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:grid lg:max-w-none lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
            <div className="lg:col-start-1">
                <BackLink to="/you/people" label="People" />
            </div>
            <PersonCardView personId={personId} />
        </div>
    );
}
