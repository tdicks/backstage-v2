import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { YouPage } from '@/features/you/YouLinks';
import { meQueryOptions } from '@/features/auth/queries';
import { YourDetailsView } from '@/features/you/YourDetailsView';

type DetailsSearch = { email?: 'changed'; link?: 'expired' | 'taken' };

export const Route = createFileRoute('/_app/you_/details')({
    validateSearch: (search: Record<string, unknown>): DetailsSearch => ({
        ...(search.email === 'changed' ? { email: 'changed' as const } : {}),
        ...(search.link === 'expired' || search.link === 'taken' ? { link: search.link } : {}),
    }),
    component: DetailsPage,
});

const linkSays = {
    changed: { tone: 'text-others-ink', text: 'Your email is changed. Your other devices are logged out.' },
    expired: { tone: 'text-problem-ink', text: 'That link has run out. Change your email again to get a new one.' },
    taken: { tone: 'text-problem-ink', text: 'Another account started using that email first, so yours stays as it is.' },
};

function DetailsPage() {
    useTitle('Your details');
    const { data: me } = useQuery(meQueryOptions());
    const { email, link } = Route.useSearch();
    const said = email ? linkSays[email] : link ? linkSays[link] : null;

    return (
        <YouPage place="details" title="Your details">
            {me ? (
                <YourDetailsView
                    me={me}
                    emailNotice={
                        said ? (
                            <p role="status" className={`text-body font-semibold ${said.tone}`}>
                                {said.text}
                            </p>
                        ) : undefined
                    }
                />
            ) : null}
        </YouPage>
    );
}
