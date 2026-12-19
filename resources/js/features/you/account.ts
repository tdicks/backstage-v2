import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { authKeys, type Me } from '@/features/auth/queries';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';

/** Each of these returns you as you are now; the cached "me" is replaced with it. */
function useMeWrite<Input>(write: (input: Input) => Promise<Me>) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (input: Input): Promise<Me> => {
            await ensureCsrfCookie();

            return write(input);
        },
        onSuccess: (me) => queryClient.setQueryData(authKeys.me(), me),
    });
}

export function useUpdateName() {
    return useMeWrite(async (name: string) => unwrap(await api.PATCH('/me', { body: { name } })).data);
}

export function useUpdatePassword() {
    return useMeWrite(async (input: { current_password?: string; password: string }) => unwrap(await api.PUT('/me/password', { body: input })).data);
}

/** Confirmed: the new address waits for its link. Not yet confirmed: fixes the address and resends. */
export function useUpdateEmail() {
    return useMeWrite(async (email: string) => unwrap(await api.PUT('/me/email', { body: { email } })).data);
}

export function useCancelEmailChange() {
    return useMeWrite(async (_: void) => unwrap(await api.DELETE('/me/email/pending')).data);
}

/** Sends the "Confirm your email" link again. Waits a minute between sends. */
export function useResendConfirmation() {
    return useMutation({
        mutationFn: async (): Promise<void> => {
            await ensureCsrfCookie();
            unwrap(await api.POST('/me/email/confirmation'));
        },
    });
}

export type Invite = { url: string; expires_at: string };

/** Tonight's invite link. The same all evening, so it's fetched fresh each visit. */
export function inviteOptions() {
    return queryOptions({
        queryKey: ['me', 'invite'] as const,
        queryFn: async (): Promise<Invite> => unwrap(await api.GET('/me/invite')).data,
        staleTime: 0,
    });
}
