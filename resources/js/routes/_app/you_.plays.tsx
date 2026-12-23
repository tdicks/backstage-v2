import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { meQueryOptions } from '@/features/auth/queries';
import { WhatYouPlayView } from '@/features/you/WhatYouPlayView';

export const Route = createFileRoute('/_app/you_/plays')({
    component: PlaysPage,
});

function PlaysPage() {
    const { data: me } = useQuery(meQueryOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-2">
            <Link
                to="/you"
                className="inline-flex min-h-11 items-center self-start px-1 text-body font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                ‹ You
            </Link>
            <h1 className="sr-only">What you play</h1>
            {me ? <WhatYouPlayView me={me} /> : null}
        </div>
    );
}
