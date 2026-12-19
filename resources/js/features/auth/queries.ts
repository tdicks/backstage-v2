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

export type RegisterInput = { name: string; email: string; password: string };

/** Join Backstage. Logs in straight away; there's no email to confirm yet. */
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

/** "What do you play?": replaces the parts you play. */
export function useSetMyParts() {
    const queryClient = useQueryClient();

    return useMutation({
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
