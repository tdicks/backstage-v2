import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { meQueryOptions } from '@/features/auth/queries';
import { PreferencesView } from '@/features/you/PreferencesView';

export const Route = createFileRoute('/_app/you_/preferences')({
    component: PreferencesPage,
});

function PreferencesPage() {
    const { data: me } = useQuery(meQueryOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/you" label="You" />
            <h1 className="text-title text-desk-ink">Preferences</h1>
            {me ? <PreferencesView me={me} /> : null}
        </div>
    );
}
