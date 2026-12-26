import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { peopleQueryOptions } from '@/features/people/queries';
import { PeopleView } from '@/features/people/PeopleView';

export const Route = createFileRoute('/_app/you_/people')({
    loader: ({ context }) => context.queryClient.ensureQueryData(peopleQueryOptions()),
    component: PeoplePage,
});

function PeoplePage() {
    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/you" label="You" />
            <h1 className="text-title text-desk-ink">People</h1>
            <PeopleView />
        </div>
    );
}
