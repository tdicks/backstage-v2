import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { meQueryOptions } from '@/features/auth/queries';
import { AboutYouView } from '@/features/you/AboutYouView';

export const Route = createFileRoute('/_app/you_/about')({
    component: AboutYouPage,
});

function AboutYouPage() {
    const { data: me } = useQuery(meQueryOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/you" label="You" />
            <h1 className="text-title text-desk-ink">About you</h1>
            {me ? <AboutYouView me={me} /> : null}
        </div>
    );
}
