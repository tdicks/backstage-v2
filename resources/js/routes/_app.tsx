import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect, useState, type CSSProperties } from "react";
import { ConnectionMarker } from "@/components/ConnectionMarker";
import { NewVersionMarker } from "@/components/NewVersionMarker";
import { PlaceNav } from "@/components/PlaceNav";
import { SearchButton, SearchLayer } from "@/features/home/SearchEverything";
import { UndoProvider } from "@/components/UndoToast";
import { LiveCorner, LiveLayer, useLiveJams } from "@/features/sheet/LiveView";
import { meQueryOptions, type Me } from "@/features/auth/queries";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { useIsNowStripShowing } from "@/lib/liveCorner";

/**
 * Layout for the five places. Needs a logged-in person (otherwise the login page) whose account
 * isn't waiting on its email (otherwise the "Check your email" page).
 */
export const Route = createFileRoute("/_app")({
    // `live` opens the full-screen running order over any page (LiveView).
    // `find` opens Search everything over any page, so the phone's back gesture closes it.
    validateSearch: (
        search: Record<string, unknown>,
    ): { live?: number; find?: true } => {
        const live = Number(search.live);
        const find =
            search.find === true ||
            search.find === "true" ||
            search.find === 1 ||
            search.find === "1";

        return {
            ...(Number.isInteger(live) && live > 0 ? { live } : {}),
            ...(find ? { find: true as const } : {}),
        };
    },
    beforeLoad: async ({ context, location }) => {
        let me: Me;

        try {
            me = await context.queryClient.ensureQueryData(meQueryOptions());
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                throw redirect({
                    to: "/login",
                    search: { redirect: location.href },
                });
            }

            throw error;
        }

        if (me.locked) {
            throw redirect({ to: "/confirm-email" });
        }
    },
    component: AppLayout,
});

function AppLayout() {
    const liveJams = useLiveJams();
    const isLive = liveJams.length > 0;
    // On the jam's page the Now strip says what's on; the circle and pill come back once it scrolls away.
    const isStripShowing = useIsNowStripShowing();
    const stepsAside =
        "transition-[opacity,visibility] duration-200 motion-reduce:transition-none";
    const badgeRoom = useBadgeRoom();

    return (
        <UndoProvider>
            {/* --live-badge-room: how far a page's corner controls move left of the Live badge on a phone. */}
            <div
                className="relative min-h-dvh pb-[calc(5rem+var(--home-bar-room))] md:pb-0"
                style={
                    {
                        "--live-badge-room": `${badgeRoom.width}px`,
                    } as CSSProperties
                }
            >
                <header className="stays-put-top hidden border-b border-white/10 bg-desk-bar text-desk-ink md:block">
                    <div className="mx-auto flex min-h-16 max-w-5xl items-center gap-6 px-4 lg:max-w-6xl lg:px-6">
                        <span className="text-heading">Backstage</span>
                        <div className="flex-1">
                            <PlaceNav />
                        </div>
                        <NewVersionMarker />
                        <ConnectionMarker />
                        <SearchButton place="header" />
                        {isLive ? (
                            <div
                                inert={isStripShowing}
                                className={cn(
                                    stepsAside,
                                    isStripShowing && "invisible opacity-0",
                                )}
                            >
                                <LiveCorner jams={liveJams} />
                            </div>
                        ) : null}
                    </div>
                </header>
                <div className="stays-put-markers pointer-events-none fixed inset-x-0 top-3 z-30 flex flex-col items-center gap-2 md:hidden">
                    <NewVersionMarker floating />
                    <ConnectionMarker floating />
                </div>
                <main className="mx-auto max-w-5xl px-4 py-6 lg:max-w-6xl lg:px-6">
                    <Outlet />
                </main>
                {/* At the far right of the page's top row on a phone, scrolling with the page (not pinned, agreed
                    2026-12-24): Search everything, and the Live badge on the night; the page's own corner controls
                    move left of them. */}
                <div
                    ref={badgeRoom.ref}
                    className="stays-put-live absolute top-[1.4375rem] right-2 z-30 flex items-center md:hidden"
                >
                    {isLive ? (
                        <div
                            inert={isStripShowing}
                            className={cn(
                                stepsAside,
                                isStripShowing && "invisible opacity-0",
                            )}
                        >
                            <LiveCorner jams={liveJams} />
                        </div>
                    ) : null}
                    <SearchButton place="corner" />
                </div>
                <div className="md:hidden">
                    <PlaceNav />
                </div>
                <LiveLayer />
                <SearchLayer />
            </div>
        </UndoProvider>
    );
}

/** The width of the corner controls on a phone (Search, and Live on the night) plus an 8px gap. */
function useBadgeRoom() {
    const [element, setElement] = useState<HTMLDivElement | null>(null);
    const [width, setWidth] = useState(0);

    useEffect(() => {
        if (!element || typeof ResizeObserver === "undefined") {
            setWidth(0);

            return;
        }

        const observer = new ResizeObserver(() =>
            setWidth(element.offsetWidth > 0 ? element.offsetWidth + 8 : 0),
        );
        observer.observe(element);

        return () => observer.disconnect();
    }, [element]);

    return { ref: setElement, width };
}
