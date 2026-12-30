import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { meQueryOptions, useLogout, type Me } from '@/features/auth/queries';
import { BackLink } from '@/components/BackLink';
import { PersonFace } from '@/components/PersonFace';
import { ConfirmEmailNote } from '@/features/you/ConfirmEmailNote';
import { RowSign, RowWords, rowList, rowTap } from '@/components/Row';
import { cn } from '@/lib/cn';

export type YouPlace = 'details' | 'about' | 'people' | 'invite' | 'notifications' | 'preferences';

/** "Bass, vocals · photo · bio": whichever of them you've added. */
function aboutYouInWords(me: Me): string | undefined {
    const plays = me.parts.length > 0 ? me.parts.map((part) => part.name).join(', ') : null;

    return [plays, me.photo_url ? 'photo' : null, me.bio ? 'bio' : null].filter(Boolean).join(' · ') || undefined;
}

/**
 * You's own column: the title, your face and name, the list of your pages and Log out. On a phone it's
 * the You page; on a laptop it stays on the left of each of your pages (agreed 2026-12-30, board I of
 * https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu), with the open one marked: a darker row with an
 * ink bar and no ›. `isMarkOnlyWide`: You itself, which shows Your details beside the list on a laptop
 * but is only the list on a phone. `isBesidePage`: on one of your pages, whose title is the page's h1,
 * so "You" here is a label in the same look rather than a second h1.
 */
export function YouLinks({ current, isMarkOnlyWide = false, isBesidePage = false }: { current?: YouPlace; isMarkOnlyWide?: boolean; isBesidePage?: boolean }) {
    const Title = isBesidePage ? 'p' : 'h1';
    const { data: me } = useQuery(meQueryOptions());
    const logout = useLogout();
    const navigate = useNavigate();

    const link = (place: YouPlace, title: string, detail?: string) => {
        const isCurrent = place === current;

        return (
            <li>
                <Link
                    to={`/you/${place}`}
                    aria-current={isCurrent && !isMarkOnlyWide ? 'page' : undefined}
                    className={cn(
                        rowTap,
                        '-mx-4 w-[calc(100%+2rem)] px-4',
                        isCurrent && 'lg:bg-rule lg:shadow-[inset_4px_0_0_var(--color-ink)] lg:[&_b]:font-extrabold',
                    )}
                >
                    <RowWords title={<b className="font-semibold">{title}</b>} detail={detail} />
                    <span className={cn('flex', isCurrent && 'lg:hidden')}>
                        <RowSign kind="page" />
                    </span>
                </Link>
            </li>
        );
    };

    return (
        <section className="stays-put-you flex flex-col gap-4">
            <Title className="text-title">You</Title>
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
            <ul aria-label="Your account" className={cn('paper overflow-hidden rounded-[4px] px-4', rowList)}>
                {link('details', 'Your details')}
                {link('about', 'About you', me ? aboutYouInWords(me) : undefined)}
                {link('people', 'People', 'Everyone who plays, and what they play')}
                {me?.can_invite ? link('invite', 'Invite someone') : null}
                {link('notifications', 'Notifications')}
                {link('preferences', 'Preferences', me && me.tips !== null ? (me.tips ? 'Tips on' : 'Tips off') : undefined)}
            </ul>
            {/* Admin is a box of its own under your pages and above Log out, so your options stay together but it
                isn't tapped by mistake while going down the list (agreed 2026-12-30). The back office is a separate
                (Filament) app, so a full page load, not a router Link. */}
            {me?.is_admin && me.email_confirmed ? (
                <ul aria-label="Back office" className="paper rounded-[4px] px-4">
                    <li>
                        <a href="/admin" className={rowTap}>
                            <RowWords title="Admin" detail="Members and the back office, best on a laptop" />
                            <RowSign kind="away" />
                        </a>
                    </li>
                </ul>
            ) : null}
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

/** On a laptop, You's column on the left (a third) and the page on the right (two thirds). */
export const youColumns = 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start lg:gap-x-8';

/**
 * One of your pages. On a phone: "‹ You", its title, then the page. On a laptop: You's column on the
 * left and the page on the right, its title a size below You's (it stays the page's h1).
 */
export function YouPage({ place, title, children }: { place: YouPlace; title: string; children: ReactNode }) {
    return (
        <div className={youColumns}>
            <div className="hidden lg:block">
                <YouLinks current={place} isBesidePage />
            </div>
            <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:max-w-none">
                <div className="lg:hidden">
                    <BackLink to="/you" label="You" />
                </div>
                <h1 className="text-title text-desk-ink lg:pt-12 lg:text-section">{title}</h1>
                {children}
            </div>
        </div>
    );
}
