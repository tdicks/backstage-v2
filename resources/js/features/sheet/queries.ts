import { queryOptions, useMutation, useQueryClient, type Mutation, type QueryClient } from '@tanstack/react-query';
import { api, ApiError, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import { currentConnection } from '@/lib/realtime/echo';
import type { components } from '@/lib/api/schema';

export type JamSummary = components['schemas']['JamResource'];
export type JamSheet = components['schemas']['JamSheetResource'];
export type SheetSet = components['schemas']['SheetSetResource'];
export type SheetSong = components['schemas']['SetSongResource'];
export type SheetSlot = components['schemas']['SlotResource'];
export type Attendance = 'coming' | 'not_coming';
export type Venue = components['schemas']['VenueResource'];
export type Display = components['schemas']['DisplayResource'];
export type JamsList = { jams: JamSummary[]; canAddJam: boolean };
export type NewJam = components['schemas']['AddJamRequest'];
export type JamChanges = Omit<components['schemas']['UpdateJamRequest'], 'version'>;

export const sheetKeys = {
    jams: () => ['jams'] as const,
    jam: (jamId: number) => ['jam', jamId] as const,
    venues: () => ['venues'] as const,
    displays: () => ['displays'] as const,
};

/** Every jam, or with `search` the ones found by name, venue, set or song (agreed 2026-12-30, board T3). */
export function jamsQueryOptions(search = '') {
    return queryOptions({
        queryKey: search === '' ? sheetKeys.jams() : [...sheetKeys.jams(), { search }],
        queryFn: async (): Promise<JamsList> => {
            const body = unwrap(await api.GET('/jams', search === '' ? {} : { params: { query: { search } } }));

            return { jams: body.data, canAddJam: body.abilities.add_jam };
        },
    });
}

/** Saved venues, most recently used first. Only admins can read them. */
export function venuesQueryOptions() {
    return queryOptions({ queryKey: sheetKeys.venues(), queryFn: async (): Promise<Venue[]> => unwrap(await api.GET('/venues')).data, staleTime: 60_000 });
}

/** The screens a jam can be shown on, for admins (agreed 2026-12-26). */
export function displaysQueryOptions() {
    return queryOptions({
        queryKey: sheetKeys.displays(),
        queryFn: async (): Promise<Display[]> => unwrap(await api.GET('/displays')).data,
        staleTime: 60_000,
    });
}

export function jamQueryOptions(jamId: number) {
    return queryOptions({
        queryKey: sheetKeys.jam(jamId),
        queryFn: async (): Promise<JamSheet> => unwrap(await api.GET('/jams/{jam}', { params: { path: { jam: jamId } } })).data,
        // Others change the sheet too. Live updates bring their changes; without a connection, fetch
        // every so often instead (more often while the jam's on), and now and then regardless.
        refetchInterval: (query) => (currentConnection() === 'connected' ? 60_000 : query.state.data?.status === 'in_session' ? 10_000 : 30_000),
    });
}

/** The 409 body: what happened in the sheet's words, and the slot as it is now. */
type SlotConflict = { message: string; data: SheetSlot };

export function isSlotConflict(error: unknown): error is ApiError & { body: SlotConflict } {
    return error instanceof ApiError && error.status === 409 && typeof error.body === 'object' && error.body !== null && 'data' in error.body;
}

export function messageOf(error: unknown, fallback: string): string {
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
export function patchSlot(queryClient: QueryClient, jamId: number, slotId: number, change: (slot: SheetSlot) => SheetSlot): void {
    queryClient.setQueryData<JamSheet>(sheetKeys.jam(jamId), (sheet) =>
        sheet === undefined
            ? sheet
            : {
                  ...sheet,
                  sets: sheet.sets.map((set) => ({
                      ...set,
                      songs: set.songs.map((song) => ({ ...song, slots: song.slots.map((slot) => (slot.id === slotId ? change(slot) : slot)) })),
                  })),
              },
    );
}

/** Finds a slot in a cached sheet, e.g. to read the version to send. */
/**
 * Wraps an Undo for a note: it only runs if the note is still as you left it (`leftWith`: who you
 * left on it, or null for free). If someone else has changed it since, nothing is overwritten and
 * the toast says why: "Sam’s on lead guitar now, so that can’t go back".
 */
export function useUndoUnlessChanged(jamId: number, tell: (message: string) => void) {
    const queryClient = useQueryClient();

    return (slotId: number, leftWith: number | null, undo: () => void) => () => {
        const slot = findSlot(queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId)), slotId);
        const now = slot?.person ?? null;

        if (slot && (now?.id ?? null) !== leftWith) {
            const part = slot.part.name.toLowerCase();
            tell(now ? `${now.name}’s on ${part} now, so that can’t go back` : `Someone changed ${part} since, so that can’t go back`);

            return;
        }

        undo();
    };
}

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
        // One note change at a time per sheet, so each sends the version the last one left.
        scope: { id: slotWritesScope(jamId) },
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
                    ? {
                          ...slot,
                          person: { id: 0, name: 'You', kind: 'you', photo_url: null, attendance: null, is_here: false },
                          swap_asks: [],
                          abilities: { sign_up: false, swap_to: false, take_name_off: true, ask_to_swap: false, show_interest: false },
                          interested: slot.interested.filter((person) => person.kind !== 'you'),
                      }
                    : {
                          ...slot,
                          person: null,
                          swap_asks: [],
                          abilities: { sign_up: true, swap_to: false, take_name_off: false, ask_to_swap: false, show_interest: true },
                      },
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
        // Stays pending until the sheet is fresh, so the song's other notes are judged on it (see isSavingSlot).
        onSettled: async () => {
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() });
            void queryClient.invalidateQueries({ queryKey: ['sets'] });
            await queryClient.invalidateQueries({ queryKey: sheetKeys.jam(jamId) });
        },
    });
}

/** The queue that note changes on one sheet take turns in (sign up, take off, who plays). */
export const slotWritesScope = (jamId: number): string => `slot-writes-${jamId}`;

/** A sign-up, take-off or who-plays change to this slot is still saving (or the sheet is catching up after it). */
export function isSavingSlot(mutation: Mutation<unknown, Error, unknown, unknown>, slotIds: readonly number[]): boolean {
    const kind = mutation.options.mutationKey?.[0];
    const variables = mutation.state.variables as { slotId?: unknown } | undefined;

    return (kind === 'slot' || kind === 'who-plays') && typeof variables?.slotId === 'number' && slotIds.includes(variables.slotId);
}

export function useSignUp(jamId: number, onProblem: (message: string) => void) {
    return useSlotWrite(jamId, 'sign-up', onProblem);
}

export function useTakeNameOff(jamId: number, onProblem: (message: string) => void) {
    return useSlotWrite(jamId, 'take-name-off', onProblem);
}

/** An answer to "Are you going?", with roughly when you'll arrive when it's given (agreed 2026-12-24). */
export type AttendanceAnswer = { status: Attendance; arriving_at?: string | null };

/** Not going forgets the time; leaving it out keeps the one you gave. */
function arrivalAfter(answer: AttendanceAnswer, before: string | null | undefined): string | null {
    if (answer.status !== 'coming') {
        return null;
    }

    return answer.arriving_at === undefined ? (before ?? null) : answer.arriving_at;
}

/** A jam card with your new answer, its going count moved by one to match. */
function answered<Card extends { your_attendance: string | null; your_arriving_at?: string | null; going?: { count: number } | null }>(
    jam: Card,
    answer: AttendanceAnswer,
): Card {
    const change = (answer.status === 'coming' ? 1 : 0) - (jam.your_attendance === 'coming' ? 1 : 0);

    return {
        ...jam,
        your_attendance: answer.status,
        your_arriving_at: arrivalAfter(answer, jam.your_arriving_at),
        going: jam.going ? { ...jam.going, count: jam.going.count + change } : jam.going,
    } as Card;
}

/** "Are you going?" Changes at once; puts the old answer back if it doesn't save. */
export function useSetAttendance(jamId: number, onProblem: (message: string) => void) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['attendance', jamId],
        mutationFn: async (answer: AttendanceAnswer): Promise<void> => {
            await ensureCsrfCookie();
            unwrap(await api.PUT('/jams/{jam}/attendance', { params: { path: { jam: jamId } }, body: answer }));
        },
        onMutate: async (answer: AttendanceAnswer) => {
            await queryClient.cancelQueries({ queryKey: sheetKeys.jam(jamId) });
            const sheetBefore = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId));
            const before = { your_attendance: sheetBefore?.your_attendance ?? null, your_arriving_at: sheetBefore?.your_arriving_at ?? null };
            queryClient.setQueryData<JamSheet>(sheetKeys.jam(jamId), (sheet) =>
                sheet ? { ...sheet, your_attendance: answer.status, your_arriving_at: arrivalAfter(answer, sheet.your_arriving_at) } : sheet,
            );
            // Home's next jam card asks the same question (agreed 2026-12-23), so it shows the answer at once too.
            queryClient.setQueryData<HomeWithJam>(homeKey, (home) =>
                home?.next_jam?.id === jamId ? { ...home, next_jam: answered(home.next_jam, answer) } : home,
            );
            // And the Jams list's cards (agreed 2026-12-24).
            queryClient.setQueryData<JamsList>(sheetKeys.jams(), (list) =>
                list ? { ...list, jams: list.jams.map((jam) => (jam.id === jamId ? answered(jam, answer) : jam)) } : list,
            );

            return { before };
        },
        onError: (error, _answer, context) => {
            queryClient.setQueryData<JamSheet>(sheetKeys.jam(jamId), (sheet) => (sheet && context ? { ...sheet, ...context.before } : sheet));
            onProblem(messageOf(error, "Couldn't save that."));
        },
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() });
            void queryClient.invalidateQueries({ queryKey: homeKey });
        },
    });
}

/** Home's query key, written out here because Home's queries already import the sheet's. */
const homeKey = ['home'] as const;

type HomeWithJam = { next_jam: { id: number; your_attendance: Attendance | null; your_arriving_at?: string | null; going?: { count: number } | null } | null };

/** The 409 body for a jam: what happened, and the jam as it is now. */
function isJamConflict(error: unknown): error is ApiError & { body: { message: string; data: JamSheet } } {
    return error instanceof ApiError && error.status === 409 && typeof error.body === 'object' && error.body !== null && 'data' in error.body;
}

/** Adds a jam (admins). The new sheet goes straight into the cache so it can be written on. */
export function useAddJam() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['jam', 'add'],
        mutationFn: async (jam: NewJam): Promise<JamSheet> => {
            await ensureCsrfCookie();

            return unwrap(await api.POST('/jams', { body: jam })).data;
        },
        onSuccess: (sheet) => queryClient.setQueryData(sheetKeys.jam(sheet.id), sheet),
        onSettled: () => void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() }),
    });
}

/**
 * Changes one or more of a jam's lines (admins). Sends the version the cache holds; on a 409 the
 * jam shows as it is now and `onProblem` says so.
 */
export function useUpdateJam(jamId: number, onProblem: (message: string) => void) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['jam', jamId, 'update'],
        mutationFn: async (changes: JamChanges): Promise<JamSheet> => {
            await ensureCsrfCookie();
            const version = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId))?.version ?? 1;

            return unwrap(await api.PATCH('/jams/{jam}', { params: { path: { jam: jamId } }, body: { ...changes, version } })).data;
        },
        onSuccess: (sheet) => queryClient.setQueryData(sheetKeys.jam(jamId), sheet),
        onError: (error) => {
            if (isJamConflict(error)) {
                queryClient.setQueryData(sheetKeys.jam(jamId), error.body.data);
            }
            onProblem(messageOf(error, "Couldn't save that."));
        },
        onSettled: () => void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() }),
    });
}

/** Deletes a jam (admins), confirmed by its name. */
export function useDeleteJam() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['jam', 'delete'],
        mutationFn: async ({ jamId, name }: { jamId: number; name: string }): Promise<void> => {
            await ensureCsrfCookie();
            const result = await api.DELETE('/jams/{jam}', { params: { path: { jam: jamId }, query: { name } } });

            if (!result.response.ok) {
                throw new ApiError(result.response.status, result.error);
            }
        },
        onSettled: () => void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() }),
    });
}

/** Saves a venue (or finds the saved one with that name) and adds it to the list. */
export function useAddVenue() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['venue', 'add'],
        mutationFn: async (venue: { name: string; address: string | null }): Promise<Venue> => {
            await ensureCsrfCookie();

            return unwrap(await api.POST('/venues', { body: venue })).data;
        },
        onSuccess: (venue) =>
            queryClient.setQueryData<Venue[]>(sheetKeys.venues(), (venues) => [venue, ...(venues ?? []).filter((saved) => saved.id !== venue.id)]),
    });
}

export type JamGoing = components['schemas']['JamGoingResource'];

/** Who's going to a jam, for the page "All N going ›" opens (agreed 2026-12-28). */
export function jamGoingQueryOptions(jamId: number) {
    return queryOptions({
        queryKey: [...sheetKeys.jam(jamId), 'going'] as const,
        queryFn: async (): Promise<JamGoing> => unwrap(await api.GET('/jams/{jam}/going', { params: { path: { jam: jamId } } })).data,
    });
}
