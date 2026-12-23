import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { meQueryOptions } from '@/features/auth/queries';
import { WhatYouPlayView } from '@/features/you/WhatYouPlayView';

export const Route = createFileRoute('/_app/you_/plays')({
    component: PlaysPage,
});

function PlaysPage() {
    const { data: me } = useQuery(meQueryOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/you" label="You" />
            <h1 className="text-title text-desk-ink">What you play</h1>
            {me ? <WhatYouPlayView me={me} /> : null}
        </div>
    );
}
