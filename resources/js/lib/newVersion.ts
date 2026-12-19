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

export function watchForNewVersion(): void {
    window.addEventListener('vite:preloadError', (event) => {
        if (reloadForNewVersion(window.sessionStorage, () => window.location.reload())) {
            event.preventDefault();
        }
    });
}
