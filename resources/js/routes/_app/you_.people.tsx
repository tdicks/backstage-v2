import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { YouPage } from '@/features/you/YouLinks';
import { peopleQueryOptions } from '@/features/people/queries';
import { PeopleView } from '@/features/people/PeopleView';

export const Route = createFileRoute('/_app/you_/people')({
    loader: ({ context }) => context.queryClient.ensureQueryData(peopleQueryOptions()),
    component: PeoplePage,
});

function PeoplePage() {
    useTitle('People');
    return (
        <YouPage place="people" title="People">
            <PeopleView />
        </YouPage>
    );
}
