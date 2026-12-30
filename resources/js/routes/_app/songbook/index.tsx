import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { songbookListOptions, type SongbookOrder, type SongbookTab } from '@/features/songbook/queries';
import { SongbookView } from '@/features/songbook/SongbookView';
import { waitBriefly } from '@/lib/motion';

type SongbookSearch = { tab?: Exclude<SongbookTab, 'all'>; q?: string; order?: Exclude<SongbookOrder, 'az'> };

const tabsInUrl: readonly string[] = ['tonight', 'standards', 'yours'];
const ordersInUrl: readonly string[] = ['artist', 'played', 'known'];

export const Route = createFileRoute('/_app/songbook/')({
    // The tab, search and order live in the address, so coming back from a song finds them as they were.
    validateSearch: (search: Record<string, unknown>): SongbookSearch => ({
        ...(typeof search.tab === 'string' && tabsInUrl.includes(search.tab) ? { tab: search.tab as SongbookSearch['tab'] } : {}),
        ...(typeof search.q === 'string' && search.q.trim() !== '' ? { q: search.q } : {}),
        ...(typeof search.order === 'string' && ordersInUrl.includes(search.order) ? { order: search.order as SongbookSearch['order'] } : {}),
    }),
    // Only on the way in: tabs, search and order on the page don't wait.
    loader: ({ context, cause, location }) => {
        if (cause !== 'enter') {
            return;
        }
        const { tab = 'all', q = '', order = 'az' } = location.search as SongbookSearch;

        return waitBriefly(context.queryClient.prefetchInfiniteQuery(songbookListOptions(tab, q, order)));
    },
    component: SongbookPage,
});

function SongbookPage() {
    useTitle('Songbook');
    const { tab = 'all', q = '', order = 'az' } = Route.useSearch();
    const navigate = Route.useNavigate();

    return (
        <div className="mx-auto w-full max-w-[45rem] lg:max-w-none">
            <SongbookView
                tab={tab}
                search={q}
                order={order}
                onChange={(next) =>
                    void navigate({
                        search: {
                            ...(next.tab === 'all' ? {} : { tab: next.tab }),
                            ...(next.search === '' ? {} : { q: next.search }),
                            ...(next.order === 'az' ? {} : { order: next.order }),
                        },
                        replace: true,
                    })
                }
            />
        </div>
    );
}
