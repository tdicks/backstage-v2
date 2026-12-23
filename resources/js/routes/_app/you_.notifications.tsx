import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { NotificationSettingsView } from '@/features/you/NotificationSettingsView';
import { notificationSettingsOptions } from '@/features/you/queries';

export const Route = createFileRoute('/_app/you_/notifications')({
    loader: ({ context }) => context.queryClient.ensureQueryData(notificationSettingsOptions()),
    component: NotificationsPage,
});

function NotificationsPage() {
    const { data: settings } = useSuspenseQuery(notificationSettingsOptions());

    return (
        <div className="mx-auto flex w-full max-w-[45rem] flex-col gap-2">
            <Link
                to="/you"
                className="inline-flex min-h-11 items-center self-start px-1 text-body font-semibold text-desk-muted focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                ‹ You
            </Link>
            <h1 className="sr-only">Notifications</h1>
            <NotificationSettingsView settings={settings} />
        </div>
    );
}
