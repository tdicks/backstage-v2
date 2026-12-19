/** Whether Backstage was opened from the Home Screen rather than in the browser. */
export function isOnHomeScreen(): boolean {
    return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Opened from an iPhone Home Screen, Safari places the bottom bar too high until
 * the page first scrolls. Scroll by a pixel and back once it has drawn, so it
 * settles straight away.
 */
export function settleHomeScreenLayout(): void {
    if (!isOnHomeScreen()) {
        return;
    }

    window.addEventListener(
        'load',
        () =>
            requestAnimationFrame(() => {
                const { scrollX, scrollY } = window;

                window.scrollTo(scrollX, scrollY + 1);
                window.scrollTo(scrollX, scrollY);
            }),
        { once: true },
    );
}
