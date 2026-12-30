import { useEffect } from 'react';

/** The app's name, after the subject in every tab's title. */
export const APP_TITLE = 'Backstage';

/**
 * The tab's title: the page's subject and the app, "Friday jam · Backstage" (agreed 2026-12-30).
 * While the subject is loading the tab says the app alone.
 */
export function useTitle(subject: string | null | undefined): void {
    useEffect(() => {
        document.title = subject ? `${subject} · ${APP_TITLE}` : APP_TITLE;
    }, [subject]);
}
