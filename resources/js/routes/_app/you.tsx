import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { meQueryOptions, useLogout } from '@/features/auth/queries';
import { ConfirmEmailNote } from '@/features/you/ConfirmEmailNote';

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
                    <span className="font-semibold">{me.name}</span> <span className="text-desk-muted">· {me.email}</span>
                </p>
            )}
            {me ? <ConfirmEmailNote me={me} /> : null}
            <Link
                to="/you/details"
                className="paper flex min-h-11 items-center justify-between rounded-[4px] px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
            >
                Your details
                <span aria-hidden="true">›</span>
            </Link>
            <Link
                to="/you/plays"
                className="paper flex min-h-11 items-center justify-between gap-3 rounded-[4px] px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
            >
                <span>
                    What you play
                    <span className="block text-sm font-normal text-muted">
                        {me && me.parts.length > 0 ? me.parts.map((part) => part.name).join(', ') : 'Not said yet'}
                    </span>
                </span>
                <span aria-hidden="true">›</span>
            </Link>
            {me?.can_invite ? (
                <Link
                    to="/you/invite"
                    className="paper flex min-h-11 items-center justify-between rounded-[4px] px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
                >
                    Invite someone
                    <span aria-hidden="true">›</span>
                </Link>
            ) : null}
            <Link
                to="/you/notifications"
                className="paper flex min-h-11 items-center justify-between rounded-[4px] px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
            >
                Notifications
                <span aria-hidden="true">›</span>
            </Link>
            {me?.is_admin && me.email_confirmed ? (
                /* The back office is a separate (Filament) app, so a full page load, not a router Link. */
                <a
                    href="/admin"
                    className="paper flex min-h-11 items-center justify-between gap-3 rounded-[4px] px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
                >
                    <span>
                        Admin
                        <span className="block text-sm font-normal text-muted">Members and the back office, best on a laptop</span>
                    </span>
                    <span aria-hidden="true">›</span>
                </a>
            ) : null}
            <button
                type="button"
                onClick={() => logout.mutate(undefined, { onSuccess: () => navigate({ to: '/login' }) })}
                className="min-h-11 self-start rounded-lg border-[1.5px] border-desk-ink/60 px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
            >
                Log out
            </button>
        </section>
    );
}
