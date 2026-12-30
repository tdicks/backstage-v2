import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { LoginForm } from '@/features/auth/LoginForm';
import { authKeys } from '@/features/auth/queries';

type LoginSearch = { redirect?: string };

export const Route = createFileRoute('/login')({
    validateSearch: (search: Record<string, unknown>): LoginSearch => ({
        redirect: typeof search.redirect === 'string' && search.redirect.startsWith('/') ? search.redirect : undefined,
    }),
    beforeLoad: ({ context }) => {
        if (context.queryClient.getQueryData(authKeys.me())) {
            throw redirect({ to: '/' });
        }
    },
    component: LoginPage,
});

function LoginPage() {
    useTitle('Log in');
    const navigate = useNavigate();
    const { redirect: redirectTo } = Route.useSearch();

    return (
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-10">
            <h1 className="text-title">Backstage</h1>
            <div className="paper rounded-[4px] p-5">
                <LoginForm onLoggedIn={(me) => navigate({ to: me.locked ? '/confirm-email' : (redirectTo ?? '/') })} />
            </div>
            <p className="text-center text-body text-desk-muted">
                New here?{' '}
                <Link to="/join" className="font-semibold text-desk-action underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-desk-ink">
                    Join Backstage
                </Link>
            </p>
        </main>
    );
}
