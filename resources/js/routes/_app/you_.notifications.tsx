import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '@/components/BackLink';
import { NotificationSettingsView } from '@/features/you/NotificationSettingsView';
import { notificationSettingsOptions } from '@/features/you/queries';

export const Route = createFileRoute('/_app/you_/notifications')({
    loader: ({ context }) => context.queryClient.ensureQueryData(notificationSettingsOptions()),
    component: NotificationsPage,
});

function NotificationsPage() {
    const { data: settings } = useSuspenseQuery(notificationSettingsOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-3">
            <BackLink to="/you" label="You" />
            <h1 className="text-title text-desk-ink">Notifications</h1>
            <NotificationSettingsView settings={settings} />
        </div>
    );
}
