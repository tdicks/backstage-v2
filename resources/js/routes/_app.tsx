import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { ConnectionMarker } from '@/components/ConnectionMarker';
import { NewVersionMarker } from '@/components/NewVersionMarker';
import { PlaceNav } from '@/components/PlaceNav';
import { UndoProvider } from '@/components/UndoToast';
import { LiveLayer, LivePill, useLiveJams } from '@/features/sheet/LiveView';
import { meQueryOptions, type Me } from '@/features/auth/queries';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/cn';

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

    return (
        <UndoProvider>
            {/* --live-room: what the Live pill takes above the bottom nav on a phone, so pages and toasts clear it. */}
            <div
                className={cn(
                    'min-h-dvh pb-[calc(5rem+var(--home-bar-room)+var(--live-room))] md:pb-0',
                    isLive ? '[--live-room:3.5rem] md:[--live-room:0px]' : '[--live-room:0px]',
                )}
            >
                <header className="stays-put-top hidden border-b border-white/10 bg-desk-bar text-desk-ink md:block">
                    <div className="mx-auto flex min-h-16 max-w-5xl items-center gap-6 px-4">
                        <span className="text-heading">Backstage</span>
                        <div className="flex-1">
                            <PlaceNav />
                        </div>
                        <NewVersionMarker />
                        <ConnectionMarker />
                        {isLive ? <LivePill jams={liveJams} className="max-w-72 shrink-0" /> : null}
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
                    <div className="stays-put-live fixed inset-x-3 bottom-[calc(4.25rem+var(--home-bar-room))] z-10 md:hidden">
                        <LivePill jams={liveJams} className="w-full" />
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
