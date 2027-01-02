import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useUndo } from '@/components/UndoToast';
import { api, ApiError, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import { messageOf, sheetKeys, type JamSheet } from './queries';

/** How a set was before Not played, as the server said: send it back to undo. */
export type HowItWas = {
    set: { played_at: string | null; skipped_at: string | null };
    songs: { id: number; played_at: string | null; skipped_at: string | null }[];
    running_order: number[];
};

/**
 * One change to the night. Each answer is the whole sheet; Mark as played also says what it
 * ticked, and Not played how the set was.
 */
export type TonightWrite =
    | { kind: 'start' | 'unstart' | 'finish' | 'reopen' }
    | { kind: 'next' | 'skip' | 'end-set'; from: number }
    | { kind: 'back'; setSongId: number }
    | { kind: 'order'; setIds: number[] }
    | { kind: 'on-now' | 'skip-set' | 'bring-back' | 'set-played'; setId: number }
    | { kind: 'aim'; setId: number; aimedAt: string | null }
    | { kind: 'start-set'; setId: number }
    | { kind: 'clear-stage' }
    | { kind: 'finish-set'; setId: number }
    | { kind: 'back-on-stage'; setId: number; since: string | null }
    | { kind: 'add-free-jam'; name: string | null; minutes: number; start?: boolean }
    | { kind: 'update-free-jam'; setId: number; name: string | null; minutes: number }
    | { kind: 'remove-free-jam' | 'restore-free-jam'; setId: number }
    | { kind: 'set-not-played'; setId: number; setSongIds: number[] }
    | { kind: 'reset-set'; setId: number }
    | { kind: 'restore-set'; setId: number; was: HowItWas };

type Answer = { sheet: JamSheet; ticked: number[]; was?: HowItWas };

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
        case 'start-set':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/sets/{set}/start', onSet(write.setId))));
        case 'clear-stage':
            return sheetOnly(unwrap(await api.DELETE('/jams/{jam}/tonight/stage', jam)));
        case 'finish-set':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/sets/{set}/finish', onSet(write.setId))));
        case 'back-on-stage':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/sets/{set}/back-on-stage', { ...onSet(write.setId), body: { since: write.since } })));
        case 'add-free-jam':
            return sheetOnly(
                unwrap(
                    await api.POST('/jams/{jam}/tonight/free-jams', {
                        ...jam,
                        body: { name: write.name, minutes: write.minutes, start: write.start ?? false },
                    }),
                ),
            );
        case 'update-free-jam':
            return sheetOnly(
                unwrap(await api.PUT('/jams/{jam}/tonight/free-jams/{set}', { ...onSet(write.setId), body: { name: write.name, minutes: write.minutes } })),
            );
        case 'remove-free-jam':
            return sheetOnly(unwrap(await api.DELETE('/jams/{jam}/tonight/free-jams/{set}', onSet(write.setId))));
        case 'restore-free-jam':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/free-jams/{set}/restore', onSet(write.setId))));
        case 'aim':
            return sheetOnly(unwrap(await api.PUT('/jams/{jam}/tonight/sets/{set}/aim', { ...onSet(write.setId), body: { aimed_at: write.aimedAt } })));
        case 'set-not-played':
            return sheetOnly(
                unwrap(await api.POST('/jams/{jam}/tonight/sets/{set}/not-played', { ...onSet(write.setId), body: { set_song_ids: write.setSongIds } })),
            );
        case 'reset-set': {
            const body = unwrap(await api.POST('/jams/{jam}/tonight/sets/{set}/reset', onSet(write.setId))) as unknown as {
                data: JamSheet;
                meta?: { was?: HowItWas };
            };

            return { sheet: body.data, ticked: [], was: body.meta?.was };
        }
        case 'restore-set':
            return sheetOnly(unwrap(await api.POST('/jams/{jam}/tonight/sets/{set}/restore', { ...onSet(write.setId), body: write.was })));
    }
}

/** The sheet with tonight's sets in a new order, their places handed out again in that order. */
export function inNewOrder(sheet: JamSheet, setIds: number[]): JamSheet {
    // Planning before the day (user decision 2027-01-01): the order lives in `plan`.
    if (!sheet.tonight && sheet.plan) {
        const planned = inNewOrder({ ...sheet, tonight: sheet.plan }, setIds);

        return { ...sheet, plan: planned.tonight };
    }

    if (!sheet.tonight) {
        return sheet;
    }

    const byId = new Map(sheet.tonight.sets.map((set) => [set.set_id, set]));
    const reordered = [...setIds.flatMap((id) => byId.get(id) ?? []), ...sheet.tonight.sets.filter((set) => !setIds.includes(set.set_id))];
    const places = sheet.tonight.sets
        .map((set) => set.place)
        .filter((place): place is number => place !== null)
        .sort((a, b) => a - b);
    let next = 0;

    return {
        ...sheet,
        tonight: { ...sheet.tonight, sets: reordered.map((set) => (set.place === null ? set : { ...set, place: places[next++] ?? set.place })) },
    };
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
        // A move in the running order shows at once; the answer brings the new times (agreed 2026-12-26).
        onMutate: async (write: TonightWrite) => {
            if (write.kind !== 'order') {
                return { before: undefined };
            }

            await queryClient.cancelQueries({ queryKey: sheetKeys.jam(jamId) });
            const before = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId));

            if (before) {
                queryClient.setQueryData(sheetKeys.jam(jamId), inNewOrder(before, write.setIds));
            }

            return { before };
        },
        onSuccess: ({ sheet }) => queryClient.setQueryData(sheetKeys.jam(jamId), sheet),
        onError: (error, _write, context) => {
            if (isNightConflict(error)) {
                queryClient.setQueryData(sheetKeys.jam(jamId), error.body.data);
            } else if (context?.before) {
                queryClient.setQueryData(sheetKeys.jam(jamId), context.before);
            }
            onProblem(messageOf(error, "Couldn't save that."));
        },
        onSettled: () => void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() }),
    });
}

/**
 * Not played, for a set: it and every song on it go back to not played (while the jam is
 * on it comes up next), with Undo putting it all back as it was.
 */
export function useNotPlayedAfterAll(jamId: number) {
    const { offerUndo, tell } = useUndo();
    const night = useTonight(jamId, tell);

    return (set: { id: number; name: string }) =>
        void night
            .mutateAsync({ kind: 'reset-set', setId: set.id })
            .then(({ was }) => {
                if (was) {
                    offerUndo({
                        message: `Marked ${set.name} not played`,
                        onUndo: () => void night.mutateAsync({ kind: 'restore-set', setId: set.id, was }).catch(() => null),
                    });
                }
            })
            .catch(() => null);
}
