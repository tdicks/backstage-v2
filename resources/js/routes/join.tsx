import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { useState } from 'react';
import { AuthPage, Said, deskLink } from '@/features/auth/AuthPage';
import { JoinForm } from '@/features/auth/JoinForm';
import { authKeys, inviterOptions, type Me } from '@/features/auth/queries';
import { WhatYouPlay } from '@/features/auth/WhatYouPlay';
import { filledButton } from '@/components/buttons';

type JoinSearch = { invite?: string };

export const Route = createFileRoute('/join')({
    validateSearch: (search: Record<string, unknown>): JoinSearch =>
        typeof search.invite === 'string' && search.invite !== '' ? { invite: search.invite } : {},
    beforeLoad: ({ context }) => {
        if (context.queryClient.getQueryData(authKeys.me())) {
            throw redirect({ to: '/' });
        }
    },
    component: JoinPage,
});

/** "Sam" from "Sam Taylor", for a friendly greeting. */
function firstName(name: string): string {
    return name.trim().split(/\s+/)[0] ?? name;
}

/**
 * Join Backstage, then "What do you play?". With a member's invite that's it, on to Home; on your
 * own, the emailed link finishes joining.
 */
function JoinPage() {
    useTitle('Join');
    const navigate = useNavigate();
    const { invite } = Route.useSearch();
    const inviter = useQuery({ ...inviterOptions(invite ?? ''), enabled: invite !== undefined });
    const [joined, setJoined] = useState<Me | null>(null);
    const inviteRanOut = invite !== undefined && inviter.isError;

    const dropInvite = () => void navigate({ to: '/join', search: {}, replace: true });

    return (
        <AuthPage
            footer={
                joined === null ? (
                    <>
                        Already joined?{' '}
                        <Link to="/login" className={deskLink}>
                            Log in
                        </Link>
                    </>
                ) : (
                    'You can change this any time on You.'
                )
            }
        >
            {joined !== null ? (
                <WhatYouPlay
                    name={firstName(joined.name)}
                    onDone={() => void (joined.locked ? navigate({ to: '/confirm-email' }) : navigate({ to: '/', search: { welcome: true } }))}
                />
            ) : inviteRanOut ? (
                <>
                    <Said>That invite has run out. Ask whoever gave you the invite for tonight’s, or join on your own and confirm your email first.</Said>
                    <button type="button" onClick={dropInvite} className={filledButton}>
                        Join on my own
                    </button>
                </>
            ) : (
                <JoinForm onJoined={setJoined} invite={invite} inviterName={inviter.data?.name} onDropInvite={dropInvite} />
            )}
        </AuthPage>
    );
}
