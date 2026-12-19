import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { PlacePlaceholder } from '@/components/PlacePlaceholder';
import { useUndo } from '@/components/UndoToast';
import { useQuery } from '@tanstack/react-query';
import { meQueryOptions } from '@/features/auth/queries';

type HomeSearch = { welcome?: boolean };

export const Route = createFileRoute('/_app/')({
    validateSearch: (search: Record<string, unknown>): HomeSearch => (search.welcome === true || search.welcome === 'true' ? { welcome: true } : {}),
    component: HomePage,
});

function HomePage() {
    const { welcome } = Route.useSearch();
    const { data: me } = useQuery(meQueryOptions());
    const { tell } = useUndo();
    const navigate = useNavigate();

    useEffect(() => {
        if (welcome && me) {
            tell(`Welcome to Backstage, ${me.name.trim().split(/\s+/)[0] ?? me.name}`);
            void navigate({ to: '/', search: {}, replace: true });
        }
    }, [welcome, me, tell, navigate]);

    return <PlacePlaceholder title="Home" intro="Your next jam, what needs you, and gaps you could fill will show here." />;
}
