import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { YouPage } from '@/features/you/YouLinks';
import { meQueryOptions } from '@/features/auth/queries';
import { PreferencesView } from '@/features/you/PreferencesView';

export const Route = createFileRoute('/_app/you_/preferences')({
    component: PreferencesPage,
});

function PreferencesPage() {
    useTitle('Preferences');
    const { data: me } = useQuery(meQueryOptions());

    return (
        <YouPage place="preferences" title="Preferences">
            {me ? <PreferencesView me={me} /> : null}
        </YouPage>
    );
}
