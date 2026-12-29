import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authKeys, type Me } from '@/features/auth/queries';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { TipPage } from './tips';

/** Changes your copy of yourself at once, and puts it back if the save fails. */
function useMeChange<Input>(change: (me: Me, input: Input) => Me, save: (input: Input) => Promise<Me>, key: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['me', 'tips', key],
        mutationFn: async (input: Input): Promise<Me> => {
            await ensureCsrfCookie();

            return save(input);
        },
        onMutate: (input) => {
            const before = queryClient.getQueryData<Me>(authKeys.me());
            queryClient.setQueryData<Me>(authKeys.me(), (me) => (me ? change(me, input) : me));

            return { before };
        },
        onError: (_error, _input, context) => queryClient.setQueryData(authKeys.me(), context?.before),
        onSuccess: (me) => queryClient.setQueryData(authKeys.me(), me),
    });
}

/** Tips on or off: Home's question, or You › Preferences. */
export function useSetTips() {
    return useMeChange<boolean>((me, on) => ({ ...me, tips: on }), async (on) => unwrap(await api.PUT('/me/tips', { body: { on } })).data, 'set');
}

/** A page's tips have been seen, so they don't show by themselves again. */
export function useSeenTips() {
    return useMeChange<TipPage>(
        (me, page) => ({ ...me, tips_seen: me.tips_seen.includes(page) ? me.tips_seen : [...me.tips_seen, page] }),
        async (page) => unwrap(await api.POST('/me/tips/seen', { body: { page } })).data,
        'seen',
    );
}

/** Show all tips again: tips on, and every page shows its tips once more. */
export function useTipsAgain() {
    return useMeChange<void>((me) => ({ ...me, tips: true, tips_seen: [] }), async () => unwrap(await api.DELETE('/me/tips/seen')).data, 'again');
}
