import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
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
    const { data: me } = useQuery(meQueryOptions());
    const { email, link } = Route.useSearch();
    const said = email ? linkSays[email] : link ? linkSays[link] : null;

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-2">
            <Link
                to="/you"
                className="inline-flex min-h-11 items-center self-start px-1 text-body font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                ‹ You
            </Link>
            <h1 className="sr-only">Your details</h1>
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
        </div>
    );
}
