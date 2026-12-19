/**
 * This phone (or browser) and notifications: whether it can have them, and signing it up or off.
 * Kept apart from React so tests can stand in for the browser.
 */

export type PhoneState =
    /** The browser has no web push at all. */
    | 'unsupported'
    /** iPhone or iPad Safari: push only works once Backstage is on the Home Screen. */
    | 'needs-home-screen'
    /** The person said no; only the phone's settings can change that. */
    | 'blocked'
    | 'off'
    | 'on';

function isAppleMobile(): boolean {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isOnHomeScreen(): boolean {
    return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function hasPush(): boolean {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function registration(): Promise<ServiceWorkerRegistration> {
    await navigator.serviceWorker.register('/sw.js');

    return navigator.serviceWorker.ready;
}

/** This phone's push subscription, if it has one. */
export async function currentSubscription(): Promise<PushSubscription | null> {
    if (!hasPush()) {
        return null;
    }

    const existing = await navigator.serviceWorker.getRegistration('/');

    return existing ? existing.pushManager.getSubscription() : null;
}

export async function phoneState(): Promise<PhoneState> {
    if (!hasPush()) {
        return isAppleMobile() && !isOnHomeScreen() ? 'needs-home-screen' : 'unsupported';
    }

    if (Notification.permission === 'denied') {
        return 'blocked';
    }

    return (await currentSubscription()) ? 'on' : 'off';
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
    const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const bytes = new Uint8Array(new ArrayBuffer(raw.length));

    for (let index = 0; index < raw.length; index += 1) {
        bytes[index] = raw.charCodeAt(index);
    }

    return bytes;
}

/** Asks the person (the phone shows its own "Allow notifications?") and signs this phone up. */
export async function subscribe(publicKey: string): Promise<PushSubscriptionJSON | null> {
    const permission = await Notification.requestPermission();

    if (permission !== 'granted') {
        return null;
    }

    const worker = await registration();
    const subscription =
        (await worker.pushManager.getSubscription()) ??
        (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));

    return subscription.toJSON();
}

/** Signs this phone off, returning the endpoint the server should forget. */
export async function unsubscribe(): Promise<string | null> {
    const subscription = await currentSubscription();

    if (!subscription) {
        return null;
    }

    await subscription.unsubscribe();

    return subscription.endpoint;
}
