import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { setsOptions, type SetsFilter, type SetsOrder } from '@/features/sets/queries';
import { SetsView } from '@/features/sets/SetsView';
import { waitBriefly } from '@/lib/motion';

type SetsSearch = { filter?: Exclude<SetsFilter, 'yours'>; q?: string; order?: Exclude<SetsOrder, 'jam'> };

export const Route = createFileRoute('/_app/sets/')({
    validateSearch: (search: Record<string, unknown>): SetsSearch => ({
        ...(search.filter === 'planned' || search.filter === 'everyone' || search.filter === 'past' ? { filter: search.filter } : {}),
        ...(typeof search.q === 'string' && search.q.trim() !== '' ? { q: search.q } : {}),
        ...(search.order === 'newest' || search.order === 'az' || search.order === 'open' ? { order: search.order } : {}),
    }),
    // Only on the way in: filters and search on the page don't wait.
    loader: ({ context, cause, location }) => {
        if (cause !== 'enter') {
            return;
        }
        const { filter = 'yours', q = '' } = location.search as SetsSearch;

        return waitBriefly(context.queryClient.prefetchQuery(setsOptions(filter, q)));
    },
    component: SetsPage,
});

function SetsPage() {
    useTitle('Sets');
    const { filter = 'yours', q = '', order = 'jam' } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        <div className="mx-auto w-full max-w-[45rem] lg:max-w-none">
            <SetsView
                filter={filter}
                onFilterChange={(next) => void navigate({ search: (current) => ({ ...current, filter: next === 'yours' ? undefined : next }), replace: true })}
                order={order}
                onOrderChange={(next) => void navigate({ search: (current) => ({ ...current, order: next === 'jam' ? undefined : next }), replace: true })}
                search={q}
                onSearchChange={(next) => void navigate({ search: (current) => ({ ...current, q: next === '' ? undefined : next }), replace: true })}
            />
        </div>
    );
}
