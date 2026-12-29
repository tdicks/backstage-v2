import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { meQueryOptions, useLogout, type Me } from '@/features/auth/queries';
import { PersonFace } from '@/components/PersonFace';
import { ConfirmEmailNote } from '@/features/you/ConfirmEmailNote';
import { RowSign, RowWords, rowList, rowTap } from '@/components/Row';
import { cn } from '@/lib/cn';

export const Route = createFileRoute('/_app/you')({
    component: YouPage,
});

/** "Bass, vocals · photo · bio": whichever of them you've added. */
function aboutYouInWords(me: Me): string | undefined {
    const plays = me.parts.length > 0 ? me.parts.map((part) => part.name).join(', ') : null;

    return [plays, me.photo_url ? 'photo' : null, me.bio ? 'bio' : null].filter(Boolean).join(' · ') || undefined;
}

function YouPage() {
    const { data: me } = useQuery(meQueryOptions());
    const logout = useLogout();
    const navigate = useNavigate();

    return (
        <section className="flex flex-col gap-4">
            <h1 className="text-title">You</h1>
            {me && (
                // Your face and name as others see them (agreed 2026-12-26).
                <div className="flex items-center gap-3.5">
                    <PersonFace name={me.name} photoUrl={me.photo_url} isYou className="size-14 text-heading" />
                    <p className="flex min-w-0 flex-col leading-snug">
                        <b className="truncate font-display text-heading">{me.name}</b>
                        <span className="truncate text-detail text-desk-muted">{me.email}</span>
                    </p>
                </div>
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
                    <Link to="/you/about" className={rowTap}>
                        <RowWords title="About you" detail={me ? aboutYouInWords(me) : undefined} />
                        <RowSign kind="page" />
                    </Link>
                </li>
                <li>
                    <Link to="/you/people" className={rowTap}>
                        <RowWords title="People" detail="Everyone who plays, and what they play" />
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
                <li>
                    <Link to="/you/preferences" className={rowTap}>
                        <RowWords title="Preferences" detail={me && me.tips !== null ? (me.tips ? 'Tips on' : 'Tips off') : undefined} />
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
