import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useTitle } from '@/lib/useTitle';
import { YouPage } from '@/features/you/YouLinks';
import { NotificationSettingsView } from '@/features/you/NotificationSettingsView';
import { notificationSettingsOptions } from '@/features/you/queries';

export const Route = createFileRoute('/_app/you_/notifications')({
    loader: ({ context }) => context.queryClient.ensureQueryData(notificationSettingsOptions()),
    component: NotificationsPage,
});

function NotificationsPage() {
    useTitle('Notifications');
    const { data: settings } = useSuspenseQuery(notificationSettingsOptions());

    return (
        <YouPage place="notifications" title="Notifications">
            <NotificationSettingsView settings={settings} />
        </YouPage>
    );
}
