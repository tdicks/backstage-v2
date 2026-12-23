import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { inviteOptions } from '@/features/you/account';
import { InviteView } from '@/features/you/InviteView';

export const Route = createFileRoute('/_app/you_/invite')({
    loader: ({ context }) => context.queryClient.ensureQueryData(inviteOptions()),
    component: InvitePage,
});

function InvitePage() {
    const { data: invite } = useSuspenseQuery(inviteOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/you" label="You" />
            <h1 className="text-title text-desk-ink">Invite someone</h1>
            <InviteView invite={invite} />
        </div>
    );
}
