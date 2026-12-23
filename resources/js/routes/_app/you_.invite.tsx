import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { inviteOptions } from '@/features/you/account';
import { InviteView } from '@/features/you/InviteView';

export const Route = createFileRoute('/_app/you_/invite')({
    loader: ({ context }) => context.queryClient.ensureQueryData(inviteOptions()),
    component: InvitePage,
});

function InvitePage() {
    const { data: invite } = useSuspenseQuery(inviteOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-2">
            <Link
                to="/you"
                className="inline-flex min-h-11 items-center self-start px-1 text-body font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                ‹ You
            </Link>
            <h1 className="sr-only">Invite someone</h1>
            <InviteView invite={invite} />
        </div>
    );
}
