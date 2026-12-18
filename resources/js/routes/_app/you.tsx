import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { meQueryOptions, useLogout } from '@/features/auth/queries';

export const Route = createFileRoute('/_app/you')({
    component: YouPage,
});

function YouPage() {
    const { data: me } = useQuery(meQueryOptions());
    const logout = useLogout();
    const navigate = useNavigate();

    return (
        <section className="flex flex-col gap-4">
            <h1 className="font-display text-3xl font-bold">You</h1>
            {me && (
                <p>
                    <span className="font-semibold">{me.name}</span> <span className="text-muted">· {me.email}</span>
                </p>
            )}
            <button
                type="button"
                onClick={() => logout.mutate(undefined, { onSuccess: () => navigate({ to: '/login' }) })}
                className="min-h-11 self-start rounded-lg border border-line bg-surface px-4 font-semibold"
            >
                Log out
            </button>
        </section>
    );
}
