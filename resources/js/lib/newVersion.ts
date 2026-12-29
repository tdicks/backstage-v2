import { useSyncExternalStore } from 'react';

const RELOADED_AT = 'backstage:reloaded-for-new-version';

/** Don't reload again within this long, so a missing file can't cause a reload loop. */
const QUIET_MS = 10_000;

/**
 * After a deploy, the files of the old build are gone. A page loaded before the
 * deploy then fails to load the code for the next screen, so load the new build
 * instead. Returns true when it reloads.
 */
export function reloadForNewVersion(storage: Pick<Storage, 'getItem' | 'setItem'>, reload: () => void, now = Date.now()): boolean {
    let last = 0;

    try {
        last = Number(storage.getItem(RELOADED_AT) ?? 0);
        storage.setItem(RELOADED_AT, String(now));
    } catch {
        return false;
    }

    if (now - last < QUIET_MS) {
        return false;
    }

    reload();

    return true;
}

/** Every response says which build is live (`X-App-Build`); the page says which one it runs. */
export const BUILD_HEADER = 'X-App-Build';

/** A newer build found within this long of coming back to the app still counts as on return. */
const RETURN_MS = 10_000;

const state = { running: null as string | null, isNewer: false, returnedAt: 0 };
const listeners = new Set<() => void>();

/** The build this page was served with, from the shell's `<meta name="app-build">`. */
export function setRunningBuild(build: string | null): void {
    state.running = build;
    state.isNewer = false;
    state.returnedAt = 0;
    listeners.forEach((listener) => listener());
}

/** Whether you're part-way through writing something, so the app mustn't reload under you. */
export function isTyping(doc: Document = document): boolean {
    const field = doc.activeElement;

    if (field instanceof HTMLElement && field.isContentEditable) {
        return true;
    }

    return (
        (field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && field.type !== 'checkbox' && field.type !== 'radio')) &&
        field.value !== ''
    );
}

function reloadUnlessTyping(): void {
    if (!isTyping()) {
        reloadForNewVersion(window.sessionStorage, () => window.location.reload());
    }
}

/**
 * Notes the live build from a response. A different one from the page's means a new version is out:
 * the app reloads itself if you've just come back to it (and aren't typing), and otherwise offers
 * Reload. "dev" never counts.
 */
export function noteLiveBuild(build: string | null, now = Date.now()): void {
    if (!build || build === 'dev' || !state.running || state.running === 'dev' || build === state.running || state.isNewer) {
        return;
    }

    state.isNewer = true;
    listeners.forEach((listener) => listener());

    if (now - state.returnedAt < RETURN_MS) {
        reloadUnlessTyping();
    }
}

/** True once a newer build than this page's is live. */
export function useNewVersion(): boolean {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);

            return () => listeners.delete(listener);
        },
        () => state.isNewer,
    );
}

/**
 * Coming back to the app (from the Home Screen, or another tab) asks the server which build is
 * live, so an app left open picks up a deploy without being closed and opened again.
 */
export function cameBack(now = Date.now()): void {
    state.returnedAt = now;

    if (state.isNewer) {
        reloadUnlessTyping();

        return;
    }

    void fetch('/up', { method: 'HEAD', cache: 'no-store' })
        .then((response) => noteLiveBuild(response.headers.get(BUILD_HEADER)))
        .catch(() => undefined);
}

/**
 * A screen's code didn't load. After a deploy that means the old build's files are gone, so load
 * the new build. With no signal a reload can only show the browser's own error page, so the page
 * says it can't reach Backstage instead (agreed 2026-12-29).
 */
export function onMissingCode(
    event: Pick<Event, 'preventDefault'>,
    isOnline = navigator.onLine,
    storage: Pick<Storage, 'getItem' | 'setItem'> = window.sessionStorage,
    reload: () => void = () => window.location.reload(),
): void {
    if (isOnline && reloadForNewVersion(storage, reload)) {
        event.preventDefault();
    }
}

export function watchForNewVersion(): void {
    setRunningBuild(document.querySelector<HTMLMetaElement>('meta[name="app-build"]')?.content ?? null);

    window.addEventListener('vite:preloadError', (event) => onMissingCode(event));

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            cameBack();
        }
    });
}
