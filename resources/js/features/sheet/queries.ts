import { queryOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, ApiError, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type JamSummary = components['schemas']['JamResource'];
export type JamSheet = components['schemas']['JamSheetResource'];
export type SheetSet = components['schemas']['SheetSetResource'];
export type SheetSong = components['schemas']['SetSongResource'];
export type SheetSlot = components['schemas']['SlotResource'];
export type Attendance = 'coming' | 'not_coming';

export const sheetKeys = {
    jams: () => ['jams'] as const,
    jam: (jamId: number) => ['jam', jamId] as const,
};

export function jamsQueryOptions() {
    return queryOptions({
        queryKey: sheetKeys.jams(),
        queryFn: async (): Promise<JamSummary[]> => unwrap(await api.GET('/jams')).data,
    });
}

export function jamQueryOptions(jamId: number) {
    return queryOptions({
        queryKey: sheetKeys.jam(jamId),
        queryFn: async (): Promise<JamSheet> => unwrap(await api.GET('/jams/{jam}', { params: { path: { jam: jamId } } })).data,
        // Others change the sheet too; keep it fresh until realtime arrives.
        refetchInterval: 30_000,
    });
}

/** The 409 body: what happened in the sheet's words, and the slot as it is now. */
type SlotConflict = { message: string; data: SheetSlot };

function isSlotConflict(error: unknown): error is ApiError & { body: SlotConflict } {
    return error instanceof ApiError && error.status === 409 && typeof error.body === 'object' && error.body !== null && 'data' in error.body;
}

function messageOf(error: unknown, fallback: string): string {
    if (
        error instanceof ApiError &&
        typeof error.body === 'object' &&
        error.body !== null &&
        'message' in error.body &&
        typeof error.body.message === 'string'
    ) {
        return error.body.message;
    }

    return fallback;
}

/** Replaces one slot in a cached sheet. */
function patchSlot(queryClient: QueryClient, jamId: number, slotId: number, change: (slot: SheetSlot) => SheetSlot): void {
    queryClient.setQueryData<JamSheet>(sheetKeys.jam(jamId), (sheet) =>
        sheet === undefined
            ? sheet
            : {
                  ...sheet,
                  sets: sheet.sets.map((set) => ({
                      ...set,
                      songs: set.songs.map((song) => ({
                          ...song,
                          slots: song.slots.map((slot) => (slot.id === slotId ? change(slot) : slot)),
                      })),
                  })),
              },
    );
}

/** Finds a slot in a cached sheet, e.g. to read the version to send. */
export function findSlot(sheet: JamSheet | undefined, slotId: number): SheetSlot | undefined {
    for (const set of sheet?.sets ?? []) {
        for (const song of set.songs) {
            const slot = song.slots.find((candidate) => candidate.id === slotId);
            if (slot) {
                return slot;
            }
        }
    }

    return undefined;
}

type SlotWrite = { slotId: number };

/**
 * Signing up and taking your name off. Both change the sheet at once, send the version the cache
 * holds, and settle with the server's slot. On a 409 the slot shows as it is now and `onProblem`
 * gets the reason ("Sam got there first").
 */
function useSlotWrite(jamId: number, kind: 'sign-up' | 'take-name-off', onProblem: (message: string) => void) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['slot', kind],
        mutationFn: async ({ slotId }: SlotWrite): Promise<SheetSlot> => {
            await ensureCsrfCookie();
            const version = findSlot(queryClient.getQueryData(sheetKeys.jam(jamId)), slotId)?.version ?? 1;
            const path = kind === 'sign-up' ? '/slots/{slot}/sign-up' : '/slots/{slot}/take-name-off';

            return unwrap(await api.POST(path, { params: { path: { slot: slotId } }, body: { version } })).data;
        },
        onMutate: async ({ slotId }: SlotWrite) => {
            await queryClient.cancelQueries({ queryKey: sheetKeys.jam(jamId) });
            const before = findSlot(queryClient.getQueryData(sheetKeys.jam(jamId)), slotId);

            patchSlot(queryClient, jamId, slotId, (slot) =>
                kind === 'sign-up'
                    ? { ...slot, person: { id: 0, name: 'You', kind: 'you', attendance: null }, abilities: { sign_up: false, take_name_off: true } }
                    : { ...slot, person: null, abilities: { sign_up: true, take_name_off: false } },
            );

            return { before };
        },
        onSuccess: (slot) => patchSlot(queryClient, jamId, slot.id, () => slot),
        onError: (error, { slotId }, context) => {
            if (isSlotConflict(error)) {
                patchSlot(queryClient, jamId, slotId, () => error.body.data);
                onProblem(error.body.message);

                return;
            }

            const before = context?.before;
            if (before) {
                patchSlot(queryClient, jamId, slotId, () => before);
            }
            onProblem(messageOf(error, kind === 'sign-up' ? "Couldn't put your name down." : "Couldn't take your name off."));
        },
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jam(jamId) });
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() });
        },
    });
}

export function useSignUp(jamId: number, onProblem: (message: string) => void) {
    return useSlotWrite(jamId, 'sign-up', onProblem);
}

export function useTakeNameOff(jamId: number, onProblem: (message: string) => void) {
    return useSlotWrite(jamId, 'take-name-off', onProblem);
}

/** "Are you coming?" Changes at once; puts the old answer back if it doesn't save. */
export function useSetAttendance(jamId: number, onProblem: (message: string) => void) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['attendance', jamId],
        mutationFn: async (status: Attendance): Promise<void> => {
            await ensureCsrfCookie();
            unwrap(await api.PUT('/jams/{jam}/attendance', { params: { path: { jam: jamId } }, body: { status } }));
        },
        onMutate: async (status: Attendance) => {
            await queryClient.cancelQueries({ queryKey: sheetKeys.jam(jamId) });
            const before = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId))?.your_attendance ?? null;
            queryClient.setQueryData<JamSheet>(sheetKeys.jam(jamId), (sheet) => (sheet ? { ...sheet, your_attendance: status } : sheet));

            return { before };
        },
        onError: (error, _status, context) => {
            queryClient.setQueryData<JamSheet>(sheetKeys.jam(jamId), (sheet) => (sheet ? { ...sheet, your_attendance: context?.before ?? null } : sheet));
            onProblem(messageOf(error, "Couldn't save that."));
        },
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() });
        },
    });
}
