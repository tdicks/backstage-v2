import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { authKeys, myPartsScope, type Me } from '@/features/auth/queries';
import { songbookKeys } from '@/features/sheet/setQueries';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import { shrinkPhoto } from '@/lib/shrinkPhoto';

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

/** "Something else" on What you play: adds a part that isn't standard, reusing one already on the shared list. */
export function useWriteInMyPart() {
    const queryClient = useQueryClient();

    return useMutation({
        scope: myPartsScope,
        mutationFn: async (name: string): Promise<Me> => {
            await ensureCsrfCookie();

            return unwrap(await api.POST('/me/parts', { body: { name } })).data;
        },
        onSuccess: (me) => {
            queryClient.setQueryData(authKeys.me(), me);
            void queryClient.invalidateQueries({ queryKey: songbookKeys.parts() });
        },
    });
}

/** About you: your bio and whether you show in People. */
export function useUpdateAboutYou() {
    return useMeWrite(async (about: { bio?: string; show_in_people?: boolean }) => unwrap(await api.PATCH('/me/about', { body: about })).data);
}

/** Your photo: shrunk on the phone first, then the server cuts a square from the middle. */
export function useUploadPhoto() {
    return useMeWrite(async (photo: File) => {
        const form = new FormData();
        form.append('photo', await shrinkPhoto(photo));

        // FormData as it is, so the browser sets the multipart boundary.
        return unwrap(await api.POST('/me/photo', { body: form as never, bodySerializer: (body: unknown) => body as FormData })).data;
    });
}

export function useRemovePhoto() {
    return useMeWrite(async (_: void) => unwrap(await api.DELETE('/me/photo')).data);
}

/** Undo for removing your photo. */
export function usePutPhotoBack() {
    return useMeWrite(async (_: void) => unwrap(await api.POST('/me/photo/back')).data);
}
