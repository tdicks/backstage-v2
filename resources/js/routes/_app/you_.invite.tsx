import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { YouPage } from '@/features/you/YouLinks';
import { inviteOptions } from '@/features/you/account';
import { InviteView } from '@/features/you/InviteView';

export const Route = createFileRoute('/_app/you_/invite')({
    loader: ({ context }) => context.queryClient.ensureQueryData(inviteOptions()),
    component: InvitePage,
});

function InvitePage() {
    useTitle('Invite someone');
    const { data: invite } = useSuspenseQuery(inviteOptions());

    return (
        <YouPage place="invite" title="Invite someone">
            <InviteView invite={invite} />
        </YouPage>
    );
}
