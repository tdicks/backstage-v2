import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { YouPage } from '@/features/you/YouLinks';
import { meQueryOptions } from '@/features/auth/queries';
import { AboutYouView } from '@/features/you/AboutYouView';

export const Route = createFileRoute('/_app/you_/about')({
    component: AboutYouPage,
});

function AboutYouPage() {
    const { data: me } = useQuery(meQueryOptions());

    return (
        <YouPage place="about" title="About you">
            {me ? <AboutYouView me={me} /> : null}
        </YouPage>
    );
}
