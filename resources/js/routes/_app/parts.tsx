import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { BackLink } from '@/components/BackLink';
import { openPartsQueryOptions } from '@/features/parts/queries';
import { PartsView, type PartsOrder } from '@/features/parts/PartsView';
import { waitBriefly } from '@/lib/motion';

type PartsSearch = { part?: number; order?: Exclude<PartsOrder, 'jam'> };

export const Route = createFileRoute('/_app/parts')({
    // The part and order live in the address, so coming back finds them as they were.
    validateSearch: (search: Record<string, unknown>): PartsSearch => ({
        ...(Number.isInteger(Number(search.part)) && Number(search.part) > 0 ? { part: Number(search.part) } : {}),
        ...(search.order === 'most' || search.order === 'fewest' ? { order: search.order } : {}),
    }),
    // Fresh each time the page is opened, and only then: nothing moves while you're on it (agreed 2026-12-28).
    loader: ({ context, cause }) => {
        if (cause !== 'enter') {
            return;
        }

        return waitBriefly(context.queryClient.fetchQuery({ ...openPartsQueryOptions(), staleTime: 0 }));
    },
    component: PartsPage,
});

function PartsPage() {
    useTitle('Parts you could play');
    const { part, order = 'jam' } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        // On a laptop two columns (agreed 2026-12-30, boards O and S2 of https://claude.ai/artifact/GerihoxcXvV6bjPLTHWodu):
        // the title, which parts and the order on the left, the sets one under another on the right.
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3 lg:grid lg:max-w-none lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
            <div className="flex flex-col gap-3 lg:col-start-1">
                <BackLink to="/" label="Home" />
                <h1 className="text-title text-desk-ink">Parts you could play</h1>
            </div>
            <PartsView
                part={part ?? null}
                order={order}
                onChange={(next) =>
                    void navigate({
                        search: { ...(next.part === null ? {} : { part: next.part }), ...(next.order === 'jam' ? {} : { order: next.order }) },
                        replace: true,
                    })
                }
            />
        </div>
    );
}
