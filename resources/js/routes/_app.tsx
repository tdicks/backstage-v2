import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { ConnectionMarker } from '@/components/ConnectionMarker';
import { NewVersionMarker } from '@/components/NewVersionMarker';
import { PlaceNav } from '@/components/PlaceNav';
import { UndoProvider } from '@/components/UndoToast';
import { LiveCircle, LiveLayer, LivePill, useLiveJams } from '@/features/sheet/LiveView';
import { meQueryOptions, type Me } from '@/features/auth/queries';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { useIsBesideAPlus, useIsNowStripShowing } from '@/lib/liveCorner';

/**
 * Layout for the five places. Needs a logged-in person (otherwise the login page) whose account
 * isn't waiting on its email (otherwise the "Check your email" page).
 */
export const Route = createFileRoute('/_app')({
    // `live` opens the full-screen running order over any page (LiveView).
    validateSearch: (search: Record<string, unknown>): { live?: number } => {
        const live = Number(search.live);

        return Number.isInteger(live) && live > 0 ? { live } : {};
    },
    beforeLoad: async ({ context, location }) => {
        let me: Me;

        try {
            me = await context.queryClient.ensureQueryData(meQueryOptions());
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                throw redirect({ to: '/login', search: { redirect: location.href } });
            }

            throw error;
        }

        if (me.locked) {
            throw redirect({ to: '/confirm-email' });
        }
    },
    component: AppLayout,
});

function AppLayout() {
    const liveJams = useLiveJams();
    const isLive = liveJams.length > 0;
    const isBesideAPlus = useIsBesideAPlus();
    // On the jam's page the Now strip says what's on; the circle and pill come back once it scrolls away.
    const isStripShowing = useIsNowStripShowing();
    const stepsAside = 'transition-[opacity,visibility] duration-200 motion-reduce:transition-none';

    return (
        <UndoProvider>
            <div className="min-h-dvh pb-[calc(5rem+var(--home-bar-room))] md:pb-0">
                <header className="stays-put-top hidden border-b border-white/10 bg-desk-bar text-desk-ink md:block">
                    <div className="mx-auto flex min-h-16 max-w-5xl items-center gap-6 px-4">
                        <span className="text-heading">Backstage</span>
                        <div className="flex-1">
                            <PlaceNav />
                        </div>
                        <NewVersionMarker />
                        <ConnectionMarker />
                        {isLive ? (
                            <div inert={isStripShowing} className={cn(stepsAside, isStripShowing && 'invisible opacity-0')}>
                                <LivePill jams={liveJams} className="max-w-72 shrink-0" />
                            </div>
                        ) : null}
                    </div>
                </header>
                <div className="stays-put-markers pointer-events-none fixed inset-x-0 top-3 z-30 flex flex-col items-center gap-2 md:hidden">
                    <NewVersionMarker floating />
                    <ConnectionMarker floating />
                </div>
                <main className="mx-auto max-w-5xl px-4 py-6">
                    <Outlet />
                </main>
                {isLive ? (
                    // Pinned in line with the page's top row: at the far right, or just left of a + (NewSetPlus).
                    <div
                        inert={isStripShowing}
                        className={cn(
                            'stays-put-live fixed top-6 z-30 md:hidden',
                            isBesideAPlus ? 'right-14' : 'right-4',
                            stepsAside,
                            isStripShowing && 'invisible opacity-0',
                        )}
                    >
                        <LiveCircle jams={liveJams} />
                    </div>
                ) : null}
                <div className="md:hidden">
                    <PlaceNav />
                </div>
                <LiveLayer />
            </div>
        </UndoProvider>
    );
}
