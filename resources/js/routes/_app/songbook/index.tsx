import { createFileRoute } from '@tanstack/react-router';
import { songbookListOptions, type SongbookTab } from '@/features/songbook/queries';
import { SongbookView } from '@/features/songbook/SongbookView';
import { waitBriefly } from '@/lib/motion';

type SongbookSearch = { tab?: Exclude<SongbookTab, 'all'>; q?: string };

const tabsInUrl: readonly string[] = ['tonight', 'standards', 'suggested', 'yours'];

export const Route = createFileRoute('/_app/songbook/')({
    // The tab and search live in the address, so coming back from a song finds them as they were.
    validateSearch: (search: Record<string, unknown>): SongbookSearch => ({
        ...(typeof search.tab === 'string' && tabsInUrl.includes(search.tab) ? { tab: search.tab as SongbookSearch['tab'] } : {}),
        ...(typeof search.q === 'string' && search.q.trim() !== '' ? { q: search.q } : {}),
    }),
    // Only on the way in: tabs and search on the page don't wait.
    loader: ({ context, cause, location }) => {
        if (cause !== 'enter') {
            return;
        }
        const { tab = 'all', q = '' } = location.search as SongbookSearch;

        return waitBriefly(context.queryClient.prefetchInfiniteQuery(songbookListOptions(tab, q)));
    },
    component: SongbookPage,
});

function SongbookPage() {
    const { tab = 'all', q = '' } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        <div className="mx-auto w-full max-w-[45rem]">
            <SongbookView
                tab={tab}
                search={q}
                onChange={(next) =>
                    void navigate({
                        search: { ...(next.tab === 'all' ? {} : { tab: next.tab }), ...(next.search === '' ? {} : { q: next.search }) },
                        replace: true,
                    })
                }
            />
        </div>
    );
}
