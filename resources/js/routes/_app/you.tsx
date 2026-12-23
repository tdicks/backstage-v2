import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { meQueryOptions, useLogout } from '@/features/auth/queries';
import { ConfirmEmailNote } from '@/features/you/ConfirmEmailNote';
import { RowSign, RowWords, rowList, rowTap } from '@/components/Row';
import { cn } from '@/lib/cn';

export const Route = createFileRoute('/_app/you')({
    component: YouPage,
});

function YouPage() {
    const { data: me } = useQuery(meQueryOptions());
    const logout = useLogout();
    const navigate = useNavigate();

    return (
        <section className="flex flex-col gap-4">
            <h1 className="text-title">You</h1>
            {me && (
                <p className="text-body">
                    <span className="font-semibold">{me.name}</span> <span className="text-desk-muted">· {me.email}</span>
                </p>
            )}
            {me ? <ConfirmEmailNote me={me} /> : null}
            <ul aria-label="Your account" className={cn('paper rounded-[4px] px-4', rowList)}>
                <li>
                    <Link to="/you/details" className={rowTap}>
                        <RowWords title="Your details" />
                        <RowSign kind="page" />
                    </Link>
                </li>
                <li>
                    <Link to="/you/plays" className={rowTap}>
                        <RowWords title="What you play" detail={me && me.parts.length > 0 ? me.parts.map((part) => part.name).join(', ') : 'Not said yet'} />
                        <RowSign kind="page" />
                    </Link>
                </li>
                {me?.can_invite ? (
                    <li>
                        <Link to="/you/invite" className={rowTap}>
                            <RowWords title="Invite someone" />
                            <RowSign kind="page" />
                        </Link>
                    </li>
                ) : null}
                <li>
                    <Link to="/you/notifications" className={rowTap}>
                        <RowWords title="Notifications" />
                        <RowSign kind="page" />
                    </Link>
                </li>
                {me?.is_admin && me.email_confirmed ? (
                    <li>
                        {/* The back office is a separate (Filament) app, so a full page load, not a router Link. */}
                        <a href="/admin" className={rowTap}>
                            <RowWords title="Admin" detail="Members and the back office, best on a laptop" />
                            <RowSign kind="away" />
                        </a>
                    </li>
                ) : null}
            </ul>
            <button
                type="button"
                onClick={() => logout.mutate(undefined, { onSuccess: () => navigate({ to: '/login' }) })}
                className="min-h-11 self-start rounded-[4px] border-[1.5px] border-desk-ink/60 px-4 text-body font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
            >
                Log out
            </button>
        </section>
    );
}
