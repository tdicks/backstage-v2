import { createFileRoute } from '@tanstack/react-router';
import type { SetsFilter } from '@/features/sets/queries';
import { SetsView } from '@/features/sets/SetsView';

type SetsSearch = { filter?: Exclude<SetsFilter, 'yours'>; q?: string };

export const Route = createFileRoute('/_app/sets/')({
    validateSearch: (search: Record<string, unknown>): SetsSearch => ({
        ...(search.filter === 'planned' || search.filter === 'everyone' || search.filter === 'past' ? { filter: search.filter } : {}),
        ...(typeof search.q === 'string' && search.q.trim() !== '' ? { q: search.q } : {}),
    }),
    component: SetsPage,
});

function SetsPage() {
    const { filter = 'yours', q = '' } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        <div className="mx-auto w-full max-w-[45rem]">
            <SetsView
                filter={filter}
                onFilterChange={(next) => void navigate({ search: (current) => ({ ...current, filter: next === 'yours' ? undefined : next }), replace: true })}
                search={q}
                onSearchChange={(next) => void navigate({ search: (current) => ({ ...current, q: next === '' ? undefined : next }), replace: true })}
            />
        </div>
    );
}
