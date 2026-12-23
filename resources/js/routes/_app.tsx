import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { ConnectionMarker } from '@/components/ConnectionMarker';
import { NewVersionMarker } from '@/components/NewVersionMarker';
import { PlaceNav } from '@/components/PlaceNav';
import { UndoProvider } from '@/components/UndoToast';
import { meQueryOptions, type Me } from '@/features/auth/queries';
import { ApiError } from '@/lib/api/client';

/**
 * Layout for the five places. Needs a logged-in person (otherwise the login page) whose account
 * isn't waiting on its email (otherwise the "Check your email" page).
 */
export const Route = createFileRoute('/_app')({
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
    return (
        <UndoProvider>
            <div className="min-h-dvh pb-[calc(5rem+var(--home-bar-room))] md:pb-0">
                <header className="stays-put-top hidden border-b border-white/10 bg-desk-bar text-desk-ink md:block">
                    <div className="mx-auto flex min-h-16 max-w-5xl items-center gap-6 px-4">
                        <span className="font-display text-xl font-bold">Backstage</span>
                        <div className="flex-1">
                            <PlaceNav />
                        </div>
                        <NewVersionMarker />
                        <ConnectionMarker />
                    </div>
                </header>
                <div className="stays-put-markers pointer-events-none fixed inset-x-0 top-3 z-30 flex flex-col items-center gap-2 md:hidden">
                    <NewVersionMarker floating />
                    <ConnectionMarker floating />
                </div>
                <main className="mx-auto max-w-5xl px-4 py-6">
                    <Outlet />
                </main>
                <div className="md:hidden">
                    <PlaceNav />
                </div>
            </div>
        </UndoProvider>
    );
}
