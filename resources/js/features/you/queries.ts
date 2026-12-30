import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { authKeys, type Me } from '@/features/auth/queries';
import { homeKeys } from '@/features/home/queries';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { subscribe, unsubscribe } from './phone';

export type NotificationSetting = components['schemas']['NotificationSettingResource'];
export type NoticeGroup = NotificationSetting['group'];
export type NotificationSettings = { groups: NotificationSetting[]; pushPublicKey: string | null };

export const youKeys = {
    notifications: () => ['me', 'notifications'] as const,
};

export function notificationSettingsOptions() {
    return queryOptions({
        queryKey: youKeys.notifications(),
        queryFn: async (): Promise<NotificationSettings> => {
            const result = unwrap(await api.GET('/me/notifications'));

            return { groups: result.data, pushPublicKey: result.meta.push_public_key };
        },
    });
}

/** Turns one group of phone notifications on or off, showing the change at once. */
export function useSetOnPhone() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['me', 'notifications', 'set'],
        mutationFn: async ({ group, phone }: { group: NoticeGroup; phone: boolean }): Promise<NotificationSettings> => {
            await ensureCsrfCookie();
            const result = unwrap(await api.PUT('/me/notifications', { body: { group, phone } }));

            return { groups: result.data, pushPublicKey: result.meta.push_public_key };
        },
        onMutate: ({ group, phone }) => {
            const before = queryClient.getQueryData<NotificationSettings>(youKeys.notifications());
            queryClient.setQueryData<NotificationSettings>(youKeys.notifications(), (settings) =>
                settings ? { ...settings, groups: settings.groups.map((setting) => (setting.group === group ? { ...setting, phone } : setting)) } : settings,
            );

            return { before };
        },
        onError: (_error, _change, context) => queryClient.setQueryData(youKeys.notifications(), context?.before),
        onSuccess: (settings) => queryClient.setQueryData(youKeys.notifications(), settings),
    });
}

/** Signs this phone up for notifications. Resolves false if the person didn't allow them. */
export function useTurnOnPhone() {
    return useMutation({
        mutationKey: ['me', 'phone', 'on'],
        mutationFn: async (publicKey: string): Promise<boolean> => {
            const subscription = await subscribe(publicKey);

            if (subscription === null || !subscription.endpoint || !subscription.keys) {
                return false;
            }

            await ensureCsrfCookie();
            const { response } = await api.POST('/me/push-subscriptions', {
                body: {
                    endpoint: subscription.endpoint,
                    keys: { p256dh: subscription.keys.p256dh ?? '', auth: subscription.keys.auth ?? '' },
                    content_encoding: 'aes128gcm',
                },
            });

            if (!response.ok) {
                throw new Error("Couldn't turn on notifications. Try again.");
            }

            return true;
        },
    });
}

/** Stops notifications to this phone, here and on the server. */
export async function turnOffPhone(): Promise<void> {
    const endpoint = await unsubscribe();

    if (endpoint !== null) {
        await ensureCsrfCookie();
        await api.DELETE('/me/push-subscriptions', { params: { query: { endpoint } } });
    }
}

export function useTurnOffPhone() {
    return useMutation({ mutationKey: ['me', 'phone', 'off'], mutationFn: turnOffPhone });
}

/**
 * Suggestions from what you've played on or off (agreed 2026-12-30): shows at once, puts it back if
 * the save fails, and Home's parts are worked out again.
 */
export function useSetSuggestions() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['me', 'suggestions'],
        mutationFn: async (on: boolean): Promise<Me> => {
            await ensureCsrfCookie();

            return unwrap(await api.PUT('/me/suggestions', { body: { on } })).data;
        },
        onMutate: (on) => {
            const before = queryClient.getQueryData<Me>(authKeys.me());
            queryClient.setQueryData<Me>(authKeys.me(), (me) => (me ? { ...me, suggestions: on } : me));

            return { before };
        },
        onError: (_error, _on, context) => queryClient.setQueryData(authKeys.me(), context?.before),
        onSuccess: (me) => {
            queryClient.setQueryData(authKeys.me(), me);
            void queryClient.invalidateQueries({ queryKey: homeKeys.home() });
        },
    });
}
