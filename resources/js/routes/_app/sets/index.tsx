import { createFileRoute } from '@tanstack/react-router';
import type { SetsFilter } from '@/features/sets/queries';
import { SetsView } from '@/features/sets/SetsView';

type SetsSearch = { filter?: Exclude<SetsFilter, 'yours'> };

export const Route = createFileRoute('/_app/sets/')({
    validateSearch: (search: Record<string, unknown>): SetsSearch =>
        search.filter === 'planned' || search.filter === 'everyone' || search.filter === 'past' ? { filter: search.filter } : {},
    component: SetsPage,
});

function SetsPage() {
    const { filter = 'yours' } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        <div className="mx-auto w-full max-w-[45rem]">
            <SetsView filter={filter} onFilterChange={(next) => void navigate({ search: next === 'yours' ? {} : { filter: next }, replace: true })} />
        </div>
    );
}
