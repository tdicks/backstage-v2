import { createFileRoute } from '@tanstack/react-router';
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

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/you/people" label="People" />
            <PersonCardView personId={personId} />
        </div>
    );
}
