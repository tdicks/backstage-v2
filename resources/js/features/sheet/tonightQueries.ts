import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import { messageOf, sheetKeys, type JamSheet } from './queries';

/** One change to the night. Each answer is the whole sheet; Mark as played also says what it ticked. */
export type TonightWrite =
    | { kind: 'start' | 'unstart' | 'finish' | 'reopen' }
    | { kind: 'next' | 'skip' | 'end-set'; from: number }
    | { kind: 'back'; setSongId: number }
    | { kind: 'order'; setIds: number[] }
    | { kind: 'on-now' | 'skip-set' | 'bring-back' | 'set-played'; setId: number }
    | { kind: 'set-not-played'; setId: number; setSongIds: number[] };

type Answer = { sheet: JamSheet; ticked: number[] };

async function send(jamId: number, write: TonightWrite): Promise<Answer> {
    await ensureCsrfCookie();
    const jam = { params: { path: { jam: jamId } } };
    const onSet = (setId: number) => ({ params: { path: { jam: jamId, set: setId } } });
    const sheetOnly = (body: { data: JamSheet }): Answer => ({ sheet: body.data, ticked: [] });

    switch (write.kind) {
        case 'start':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/start', jam)));
        case 'unstart':
            return sheetOnly(unwrap(await api.DELETE('/jams/{jam}/tonight/start', jam)));
        case 'finish':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/finish', jam)));
        case 'reopen':
            return sheetOnly(unwrap(await api.DELETE('/jams/{jam}/tonight/finish', jam)));
        case 'next':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/next', { ...jam, body: { from: write.from } })));
        case 'skip':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/skip', { ...jam, body: { from: write.from } })));
        case 'end-set':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/end-set', { ...jam, body: { from: write.from } })));
        case 'back':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/back/{setSong}', { params: { path: { jam: jamId, setSong: write.setSongId } } })));
        case 'order':
            return sheetOnly(unwrap(await api.PUT('/jams/{jam}/tonight/running-order', { ...jam, body: { set_ids: write.setIds } })));
        case 'on-now':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/sets/{set}/on-now', onSet(write.setId))));
        case 'skip-set':
            return sheetOnly(unwrap(await api.PUT('/jams/{jam}/tonight/sets/{set}/skipped', onSet(write.setId))));
        case 'bring-back':
            return sheetOnly(unwrap(await api.DELETE('/jams/{jam}/tonight/sets/{set}/skipped', onSet(write.setId))));
        case 'set-played': {
            const body = unwrap(await api.PUT('/jams/{jam}/tonight/sets/{set}/played', onSet(write.setId))) as unknown as {
                data: JamSheet;
                meta?: { ticked?: number[] };
            };

            return { sheet: body.data, ticked: body.meta?.ticked ?? [] };
        }
        case 'set-not-played':
            return sheetOnly(
                unwrap(await api.POST('/jams/{jam}/tonight/sets/{set}/not-played', { ...onSet(write.setId), body: { set_song_ids: write.setSongIds } })),
            );
    }
}

function isNightConflict(error: unknown): error is ApiError & { body: { message: string; data: JamSheet } } {
    return error instanceof ApiError && error.status === 409 && typeof error.body === 'object' && error.body !== null && 'data' in error.body;
}

/**
 * Runs the night: one write at a time per jam, each answer replacing the cached sheet. When
 * someone else already moved the jam on, the sheet shows where it is now and `onProblem` says so.
 */
export function useTonight(jamId: number, onProblem: (message: string) => void) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['tonight', jamId],
        scope: { id: `tonight-${jamId}` },
        mutationFn: (write: TonightWrite) => send(jamId, write),
        onSuccess: ({ sheet }) => queryClient.setQueryData(sheetKeys.jam(jamId), sheet),
        onError: (error) => {
            if (isNightConflict(error)) {
                queryClient.setQueryData(sheetKeys.jam(jamId), error.body.data);
            }
            onProblem(messageOf(error, "Couldn't save that."));
        },
        onSettled: () => void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() }),
    });
}
