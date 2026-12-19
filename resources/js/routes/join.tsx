import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { JoinForm } from '@/features/auth/JoinForm';
import { authKeys } from '@/features/auth/queries';
import { WhatYouPlay } from '@/features/auth/WhatYouPlay';

export const Route = createFileRoute('/join')({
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

/** Join Backstage, then "What do you play?", then Home. */
function JoinPage() {
    const navigate = useNavigate();
    const [joinedAs, setJoinedAs] = useState<string | null>(null);

    return (
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-10">
            <h1 className="font-display text-3xl font-bold">Backstage</h1>
            <div className="paper rounded-[4px] p-5">
                {joinedAs === null ? (
                    <JoinForm onJoined={(me) => setJoinedAs(firstName(me.name))} />
                ) : (
                    <WhatYouPlay name={joinedAs} onDone={() => void navigate({ to: '/', search: { welcome: true } })} />
                )}
            </div>
            <p className="text-center text-sm text-desk-muted">
                {joinedAs === null ? (
                    <>
                        Already joined?{' '}
                        <Link
                            to="/login"
                            className="font-semibold text-desk-action underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-desk-ink"
                        >
                            Log in
                        </Link>
                    </>
                ) : (
                    'You can change this any time on You.'
                )}
            </p>
        </main>
    );
}
