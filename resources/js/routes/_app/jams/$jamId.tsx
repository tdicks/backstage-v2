import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { BackLink } from "@/components/BackLink";
import { NewSetPlus } from "@/components/NewSetPlus";
import { JamSheetView } from "@/features/sheet/JamSheetView";
import { jamQueryOptions } from "@/features/sheet/queries";
import { cn } from "@/lib/cn";

export const Route = createFileRoute("/_app/jams/$jamId")({
    params: {
        parse: ({ jamId }) => ({ jamId: Number(jamId) }),
        stringify: ({ jamId }) => ({ jamId: String(jamId) }),
    },
    // The set filter lives in the address, so coming back keeps it (agreed 2026-12-22).
    validateSearch: (
        search: Record<string, unknown>,
    ): { show?: "yours" | "mine" | "open" } =>
        search.show === "yours" ||
        search.show === "mine" ||
        search.show === "open"
            ? { show: search.show }
            : {},
    loader: ({ context, params }) =>
        context.queryClient.ensureQueryData(jamQueryOptions(params.jamId)),
    component: JamPage,
});

function JamPage() {
    const { jamId } = Route.useParams();
    const { show } = Route.useSearch();
    const navigate = Route.useNavigate();
    const { data: sheet } = useQuery(jamQueryOptions(jamId));
    const [startSetRequest, setStartSetRequest] = useState(0);

    return (
        // On the jam's day the Now strip sits beside the sheet on a wide screen.
        // On the jam's day the Now strip sits beside the sheet on a wide screen; on other days the jam
        // and its sets are two columns there.
        <div
            className={cn(
                "mx-auto flex w-full max-w-[45rem] flex-col gap-3",
                sheet?.tonight ? "lg:max-w-5xl" : "lg:max-w-none",
            )}
        >
            <JamSheetView
                top={
                    // The + to start a set sits at the page's top right, as on Sets (agreed 2026-12-23). On a laptop
                    // it's the "Start a new set" button under the filters instead.
                    <div className="-mb-1 flex items-center">
                        <BackLink to="/jams" label="Jams" />
                        {sheet?.abilities.start_set &&
                        sheet.status !== "finished" ? (
                            <NewSetPlus
                                label="Start a new set"
                                onClick={() =>
                                    setStartSetRequest(startSetRequest + 1)
                                }
                                className={
                                    sheet.tonight ? undefined : "lg:hidden"
                                }
                            />
                        ) : null}
                    </div>
                }
                jamId={jamId}
                startSetRequest={startSetRequest}
                filter={show ?? "all"}
                onFilterChange={(filter) =>
                    void navigate({
                        search: filter === "all" ? {} : { show: filter },
                        replace: true,
                        resetScroll: false,
                    })
                }
            />
        </div>
    );
}
