import { createFileRoute, redirect } from '@tanstack/react-router';

/** What you play became part of About you (agreed 2026-12-26). */
export const Route = createFileRoute('/_app/you_/plays')({
    beforeLoad: () => {
        throw redirect({ to: '/you/about', replace: true });
    },
});
