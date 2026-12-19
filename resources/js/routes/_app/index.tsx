import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useUndo } from '@/components/UndoToast';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { meQueryOptions } from '@/features/auth/queries';
import { HomeView } from '@/features/home/HomeView';
import { homeQueryOptions } from '@/features/home/queries';

type HomeSearch = { welcome?: boolean };

export const Route = createFileRoute('/_app/')({
    loader: ({ context }) => context.queryClient.ensureQueryData(homeQueryOptions()),
    validateSearch: (search: Record<string, unknown>): HomeSearch => (search.welcome === true || search.welcome === 'true' ? { welcome: true } : {}),
    component: HomePage,
});

function HomePage() {
    const { welcome } = Route.useSearch();
    const { data: me } = useQuery(meQueryOptions());
    const { data: home } = useSuspenseQuery(homeQueryOptions());
    const { tell } = useUndo();
    const navigate = useNavigate();

    useEffect(() => {
        if (welcome && me) {
            tell(`Welcome to Backstage, ${me.name.trim().split(/\s+/)[0] ?? me.name}`);
            void navigate({ to: '/', search: {}, replace: true });
        }
    }, [welcome, me, tell, navigate]);

    return <HomeView home={home} />;
}
