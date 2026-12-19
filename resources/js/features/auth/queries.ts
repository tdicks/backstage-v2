import { turnOffPhone } from '@/features/you/queries';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type Me = components['schemas']['MeResource'];

export const authKeys = {
    me: () => ['me'] as const,
};

export function meQueryOptions() {
    return queryOptions({
        queryKey: authKeys.me(),
        queryFn: async (): Promise<Me> => unwrap(await api.GET('/me')).data,
        staleTime: 5 * 60_000,
    });
}

export type LoginInput = { email: string; password: string; remember?: boolean };

export function useLogin() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (input: LoginInput): Promise<Me> => {
            await ensureCsrfCookie();

            return unwrap(await api.POST('/login', { body: input })).data;
        },
        onSuccess: (me) => {
            queryClient.setQueryData(authKeys.me(), me);
        },
    });
}

/** A password on your own; with an invite, none (one can be chosen later). */
export type RegisterInput = { name: string; email: string; password?: string; invite?: string };

/**
 * Join Backstage, logging in on this device. On your own, the account waits on the emailed link;
 * with a member's invite it's straight in.
 */
export function useRegister() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (input: RegisterInput): Promise<Me> => {
            await ensureCsrfCookie();

            return unwrap(await api.POST('/register', { body: input })).data;
        },
        onSuccess: (me) => {
            queryClient.setQueryData(authKeys.me(), me);
        },
    });
}

/** Writes to the parts you play go one at a time, so quick taps land in the order they were made. */
export const myPartsScope = { id: 'my-parts' };

/** "What do you play?": replaces the parts you play. */
export function useSetMyParts() {
    const queryClient = useQueryClient();

    return useMutation({
        scope: myPartsScope,
        mutationFn: async (partIds: number[]): Promise<Me> => {
            await ensureCsrfCookie();

            return unwrap(await api.PUT('/me/parts', { body: { part_ids: partIds } })).data;
        },
        onSuccess: (me) => {
            queryClient.setQueryData(authKeys.me(), me);
        },
    });
}

export function useLogout() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (): Promise<void> => {
            await turnOffPhone().catch(() => undefined);
            await ensureCsrfCookie();
            const { response } = await api.POST('/logout');
            if (!response.ok) {
                throw new Error('Logout failed');
            }
        },
        onSuccess: () => {
            queryClient.clear();
        },
    });
}

/** Who an invite is from, for "Jo Bloggs invited you". Errors once the invite has run out. */
export function inviterOptions(token: string) {
    return queryOptions({
        queryKey: ['invites', token] as const,
        queryFn: async (): Promise<{ name: string }> => unwrap(await api.GET('/invites/{token}', { params: { path: { token } } })).data,
        retry: false,
        staleTime: Infinity,
    });
}

/** "Email me a link to log in": emails a link, answering the same whether or not the account exists. */
export function useForgotPassword() {
    return useMutation({
        mutationFn: async (email: string): Promise<void> => {
            await ensureCsrfCookie();
            unwrap(await api.POST('/forgot-password', { body: { email } }));
        },
    });
}

export type ResetPasswordInput = { token: string; email: string; password: string };

/** Chooses a new password from the emailed link and logs in. */
export function useResetPassword() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (input: ResetPasswordInput): Promise<Me> => {
            await ensureCsrfCookie();

            return unwrap(await api.POST('/reset-password', { body: input })).data;
        },
        onSuccess: (me) => {
            queryClient.clear();
            queryClient.setQueryData(authKeys.me(), me);
        },
    });
}
