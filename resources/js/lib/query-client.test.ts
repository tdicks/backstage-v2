import { describe, expect, it } from 'vitest';
import { createQueryClient } from './query-client';

function deferred() {
    let resolve: () => void = () => undefined;
    const promise = new Promise<void>((done) => (resolve = done));

    return { promise, resolve };
}

describe('createQueryClient', () => {
    it('keeps a refresh back while a change is still saving, so the change never flips back, then fetches again (agreed 2026-12-29)', async () => {
        const queryClient = createQueryClient();
        let server = 'Going';
        const queryFn = () => Promise.resolve(server);
        await queryClient.fetchQuery({ queryKey: ['answer'], queryFn });

        const save = deferred();
        const saving = queryClient
            .getMutationCache()
            .build(queryClient, {
                mutationFn: async () => {
                    await save.promise;
                    server = 'Not going';
                },
                onMutate: () => void queryClient.setQueryData(['answer'], 'Not going'),
            })
            .execute(undefined);
        await Promise.resolve();
        expect(queryClient.getQueryData(['answer'])).toBe('Not going');

        // A refresh comes back before the server has the change.
        await queryClient.fetchQuery({ queryKey: ['answer'], queryFn, staleTime: 0 });
        expect(queryClient.getQueryData(['answer'])).toBe('Not going');

        save.resolve();
        await saving;
        await new Promise((done) => setTimeout(done, 0));
        expect(queryClient.getQueryCache().find({ queryKey: ['answer'] })?.state.isInvalidated).toBe(true);

        await queryClient.fetchQuery({ queryKey: ['answer'], queryFn, staleTime: 0 });
        expect(queryClient.getQueryData(['answer'])).toBe('Not going');
    });

    it('shows refreshes straight away when nothing is saving', async () => {
        const queryClient = createQueryClient();
        let server = 'Going';
        await queryClient.fetchQuery({ queryKey: ['answer'], queryFn: () => Promise.resolve(server) });

        server = 'Maybe';
        await queryClient.fetchQuery({ queryKey: ['answer'], queryFn: () => Promise.resolve(server), staleTime: 0 });

        expect(queryClient.getQueryData(['answer'])).toBe('Maybe');
    });
});
