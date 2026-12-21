import { createFileRoute, redirect } from '@tanstack/react-router';

/** My sets became Sets (2026-12-21); old links and Home Screen bookmarks still land there. */
export const Route = createFileRoute('/_app/my-sets')({
    beforeLoad: () => {
        throw redirect({ to: '/sets', replace: true });
    },
});
