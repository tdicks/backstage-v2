import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { ConnectionMarker } from '@/components/ConnectionMarker';
import { PlaceNav } from '@/components/PlaceNav';
import { UndoProvider } from '@/components/UndoToast';
import { meQueryOptions } from '@/features/auth/queries';
import { ApiError } from '@/lib/api/client';

/**
 * Layout for the five places. Needs a logged-in person; otherwise goes to the login page.
 */
export const Route = createFileRoute('/_app')({
    beforeLoad: async ({ context, location }) => {
        try {
            await context.queryClient.ensureQueryData(meQueryOptions());
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                throw redirect({ to: '/login', search: { redirect: location.href } });
            }

            throw error;
        }
    },
    component: AppLayout,
});

function AppLayout() {
    return (
        <UndoProvider>
            <div className="min-h-dvh pb-[calc(5rem+var(--home-bar-room))] md:pb-0">
                <header className="border-b border-white/10 bg-desk-bar text-desk-ink">
                    <div className="mx-auto flex min-h-16 max-w-5xl items-center gap-6 px-4">
                        <span className="font-display text-xl font-bold">Backstage</span>
                        <div className="hidden flex-1 md:block">
                            <PlaceNav />
                        </div>
                        <div className="ml-auto md:ml-0">
                            <ConnectionMarker />
                        </div>
                    </div>
                </header>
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
