import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useUndo } from '@/components/UndoToast';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { meQueryOptions } from '@/features/auth/queries';
import { HomeView } from '@/features/home/HomeView';
import { ConfirmEmailNote } from '@/features/you/ConfirmEmailNote';
import { homeQueryOptions } from '@/features/home/queries';
import { SearchEverythingLayer } from '@/features/home/SearchEverything';

/** `find` keeps Search everything open, so the phone's back gesture closes it. */
type HomeSearch = { welcome?: boolean; confirmed?: boolean; password?: 'changed'; find?: true };

export const Route = createFileRoute('/_app/')({
    loader: ({ context }) => context.queryClient.ensureQueryData(homeQueryOptions()),
    validateSearch: (search: Record<string, unknown>): HomeSearch => ({
        ...(search.welcome === true || search.welcome === 'true' ? { welcome: true } : {}),
        ...(search.confirmed === 1 || search.confirmed === '1' || search.confirmed === true ? { confirmed: true } : {}),
        ...(search.password === 'changed' ? { password: 'changed' as const } : {}),
        ...(search.find === true || search.find === 'true' || search.find === 1 || search.find === '1' ? { find: true as const } : {}),
    }),
    component: HomePage,
});

function HomePage() {
    const { welcome, confirmed, password, find } = Route.useSearch();
    const router = useRouter();
    const { data: me } = useQuery(meQueryOptions());
    const { data: home } = useSuspenseQuery(homeQueryOptions());
    const { tell } = useUndo();
    const navigate = useNavigate();

    useEffect(() => {
        const message =
            welcome && me
                ? `Welcome to Backstage, ${me.name.trim().split(/\s+/)[0] ?? me.name}`
                : confirmed
                  ? 'Email confirmed'
                  : password
                    ? 'Password saved'
                    : null;

        if (message) {
            tell(message);
            void navigate({ to: '/', search: {}, replace: true });
        }
    }, [welcome, confirmed, password, me, tell, navigate]);

    const openSearch = () =>
        void navigate({ to: '/', search: { find: true }, state: ((previous: Record<string, unknown>) => ({ ...previous, isFindOpenedHere: true })) as never });

    const closeSearch = () => {
        const state = router.state.location.state as unknown as Record<string, unknown>;

        if (state.isFindOpenedHere === true) {
            router.history.back();
        } else {
            void navigate({ to: '/', search: {}, replace: true });
        }
    };

    return (
        <div className="flex flex-col gap-4">
            {me ? <ConfirmEmailNote me={me} /> : null}
            <HomeView home={home} onSearch={openSearch} />
            {find ? <SearchEverythingLayer onClose={closeSearch} /> : null}
        </div>
    );
}
