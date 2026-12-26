import { keepPreviousData, queryOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, ApiError, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { messageOf, sheetKeys, type JamSheet, type SheetSet } from './queries';

export type SongbookSong = components['schemas']['SongResource'];
export type PartOption = components['schemas']['PartResource'];
export type Member = components['schemas']['PersonResource'];
export type DeezerSong = components['schemas']['DeezerSongResource'];
export type ArtistSuggestion = components['schemas']['ArtistSuggestionResource'];

export const songbookKeys = {
    search: (search: string) => ['songbook', { search }] as const,
    deezer: (search: string) => ['deezer', { search }] as const,
    artists: (search: string) => ['artists', { search }] as const,
    parts: () => ['parts'] as const,
    people: (search: string) => ['people', { search }] as const,
};

/**
 * Songs matching what was typed, and, when it held both the song and who it's by ("Megadeth -
 * Symphony of Destruction"), which half is which, for writing a new song in.
 */
export type SongSearchResult = { songs: SongbookSong[]; writtenAs: { title: string; artist: string } | null };

export function songSearchOptions(search: string) {
    return queryOptions({
        queryKey: songbookKeys.search(search),
        queryFn: async (): Promise<SongSearchResult> => {
            const result = unwrap(await api.GET('/songs', { params: { query: { search } } }));

            return { songs: result.data, writtenAs: result.meta.written_as };
        },
        enabled: search.trim().length >= 2,
        placeholderData: keepPreviousData,
        staleTime: 30_000,
    });
}

/** Songs found on Deezer that aren't in the songbook yet, and whether Deezer could be reached. Waits for three letters. */
export function deezerSongsOptions(search: string) {
    return queryOptions({
        queryKey: songbookKeys.deezer(search),
        queryFn: async (): Promise<{ songs: DeezerSong[]; isReachable: boolean }> => {
            const result = unwrap(await api.GET('/songs/deezer', { params: { query: { search } } }));

            return { songs: result.data, isReachable: result.meta.reachable };
        },
        enabled: search.trim().length >= 3,
        placeholderData: keepPreviousData,
        staleTime: 5 * 60_000,
        retry: false,
    });
}

/** Who a song could be by: songbook artists first, then Deezer's spellings. Waits for two letters. */
export function artistSuggestionsOptions(search: string) {
    return queryOptions({
        queryKey: songbookKeys.artists(search),
        queryFn: async (): Promise<ArtistSuggestion[]> => unwrap(await api.GET('/artists', { params: { query: { search } } })).data,
        enabled: search.trim().length >= 2,
        placeholderData: keepPreviousData,
        staleTime: 5 * 60_000,
        retry: false,
    });
}

export function partsOptions() {
    return queryOptions({
        queryKey: songbookKeys.parts(),
        queryFn: async (): Promise<PartOption[]> => unwrap(await api.GET('/parts')).data,
        staleTime: 5 * 60_000,
    });
}

/** Members by name. With a jam, each says whether they're going to it (a planned set's stand-in sheet has no jam). */
export function peopleSearchOptions(search: string, jamId?: number) {
    return queryOptions({
        queryKey: [...songbookKeys.people(search), jamId !== undefined && jamId > 0 ? jamId : null],
        queryFn: async (): Promise<Member[]> =>
            unwrap(await api.GET('/people', { params: { query: { search, ...(jamId !== undefined && jamId > 0 ? { jam: jamId } : {}) } } })).data,
        enabled: search.trim().length >= 2,
        placeholderData: keepPreviousData,
        staleTime: 30_000,
    });
}

/** Puts a set into the cached sheet: replaces it, or adds it at the end when it's new or back. */
export function putSet(queryClient: QueryClient, jamId: number, set: SheetSet): void {
    queryClient.setQueryData<JamSheet>(sheetKeys.jam(jamId), (sheet) => {
        if (sheet === undefined) {
            return sheet;
        }

        const exists = sheet.sets.some((candidate) => candidate.id === set.id);

        return { ...sheet, sets: exists ? sheet.sets.map((candidate) => (candidate.id === set.id ? set : candidate)) : [...sheet.sets, set] };
    });
}

function isSetConflict(error: unknown): error is ApiError & { body: { message: string; data: SheetSet } } {
    return error instanceof ApiError && error.status === 409 && typeof error.body === 'object' && error.body !== null && 'data' in error.body;
}

async function noContent(result: { error?: unknown; response: Response }): Promise<null> {
    if (!result.response.ok) {
        throw new ApiError(result.response.status, result.error);
    }

    return null;
}

/**
 * Every change to a set: each returns the set as it now stands (or nothing, for a rub-out), which
 * goes straight onto the sheet. Problems are told in the sheet's words; a 409 shows the set as it is.
 */
export type SetWrite =
    | { kind: 'start'; name: string | null }
    | {
          kind: 'update';
          setId: number;
          changes: { name?: string; description?: string | null; is_taking_names?: boolean; is_featured?: boolean; is_looking_for_performers?: boolean };
      }
    | { kind: 'rub-out-set'; setId: number }
    | { kind: 'restore-set'; setId: number }
    | { kind: 'add-helper'; setId: number; personId: number }
    | { kind: 'remove-helper'; setId: number; personId: number }
    | { kind: 'hand-over'; setId: number; personId: number; previousOwnerStays?: boolean; undo?: boolean }
    | { kind: 'add-song'; setId: number; songId: number }
    | { kind: 'reorder'; setId: number; setSongIds: number[]; undo?: boolean }
    | { kind: 'note'; setSongId: number; note: string | null }
    | { kind: 'rub-out-song'; setSongId: number }
    | { kind: 'restore-song'; setSongId: number }
    | { kind: 'add-part'; setSongId: number; partId?: number; name?: string }
    | { kind: 'rub-out-part'; slotId: number }
    | { kind: 'restore-part'; slotId: number }
    | { kind: 'tick-off'; setSongId: number; played: boolean };

function versionOf(queryClient: QueryClient, jamId: number, setId: number): number {
    return queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId))?.sets.find((set) => set.id === setId)?.version ?? 1;
}

async function send(queryClient: QueryClient, jamId: number, write: SetWrite): Promise<SheetSet | null> {
    await ensureCsrfCookie();

    switch (write.kind) {
        case 'start':
            return unwrap(await api.POST('/jams/{jam}/sets', { params: { path: { jam: jamId } }, body: { name: write.name } })).data;
        case 'update':
            return unwrap(
                await api.PATCH('/sets/{set}', {
                    params: { path: { set: write.setId } },
                    body: { ...write.changes, version: versionOf(queryClient, jamId, write.setId) },
                }),
            ).data;
        case 'rub-out-set':
            return noContent(await api.DELETE('/sets/{set}', { params: { path: { set: write.setId } } }));
        case 'restore-set':
            return unwrap(await api.POST('/sets/{set}/restore', { params: { path: { set: write.setId } } })).data;
        case 'add-helper':
            return unwrap(await api.POST('/sets/{set}/helpers', { params: { path: { set: write.setId } }, body: { person_id: write.personId } })).data;
        case 'remove-helper':
            return unwrap(await api.DELETE('/sets/{set}/helpers/{person}', { params: { path: { set: write.setId, person: write.personId } } })).data;
        case 'hand-over':
            return unwrap(
                await api.PUT('/sets/{set}/owner', {
                    params: { path: { set: write.setId } },
                    body: {
                        person_id: write.personId,
                        ...(write.previousOwnerStays === false ? { previous_owner_stays: false } : {}),
                        ...(write.undo ? { undo: true } : {}),
                    },
                }),
            ).data;
        case 'add-song':
            return unwrap(await api.POST('/sets/{set}/songs', { params: { path: { set: write.setId } }, body: { song_id: write.songId } })).data;
        case 'reorder':
            return unwrap(
                await api.PUT('/sets/{set}/song-order', {
                    params: { path: { set: write.setId } },
                    body: { set_song_ids: write.setSongIds, ...(write.undo ? { undo: true } : {}) },
                }),
            ).data;
        case 'note':
            return unwrap(await api.PATCH('/set-songs/{setSong}', { params: { path: { setSong: write.setSongId } }, body: { note: write.note } })).data;
        case 'rub-out-song':
            return noContent(await api.DELETE('/set-songs/{setSong}', { params: { path: { setSong: write.setSongId } } }));
        case 'restore-song':
            return unwrap(await api.POST('/set-songs/{setSong}/restore', { params: { path: { setSong: write.setSongId } } })).data;
        case 'add-part':
            return unwrap(
                await api.POST('/set-songs/{setSong}/parts', {
                    params: { path: { setSong: write.setSongId } },
                    body: write.partId !== undefined ? { part_id: write.partId } : { name: write.name ?? '' },
                }),
            ).data;
        case 'rub-out-part':
            return noContent(await api.DELETE('/slots/{slot}', { params: { path: { slot: write.slotId } } }));
        case 'restore-part':
            return unwrap(await api.POST('/slots/{slot}/restore', { params: { path: { slot: write.slotId } } })).data;
        case 'tick-off':
            return write.played
                ? unwrap(await api.PUT('/set-songs/{setSong}/played', { params: { path: { setSong: write.setSongId } } })).data
                : unwrap(await api.DELETE('/set-songs/{setSong}/played', { params: { path: { setSong: write.setSongId } } })).data;
    }
}

/**
 * Takes a rubbed-out set, song or part off the cached sheet at once, so it goes as soon as it's
 * tapped, and ticks a song off (or unticks it), reorders songs and writes notes at once too.
 */
function rubOutLocally(queryClient: QueryClient, jamId: number, write: SetWrite): void {
    queryClient.setQueryData<JamSheet>(sheetKeys.jam(jamId), (sheet) => {
        if (sheet === undefined) {
            return sheet;
        }

        if (write.kind === 'rub-out-set') {
            return { ...sheet, sets: sheet.sets.filter((set) => set.id !== write.setId) };
        }

        if (write.kind === 'rub-out-song') {
            return { ...sheet, sets: sheet.sets.map((set) => ({ ...set, songs: set.songs.filter((song) => song.id !== write.setSongId) })) };
        }

        if (write.kind === 'tick-off') {
            const playedAt = write.played ? new Date().toISOString() : null;

            return {
                ...sheet,
                sets: sheet.sets.map((set) => ({
                    ...set,
                    songs: set.songs.map((song) => (song.id === write.setSongId ? { ...song, played_at: playedAt } : song)),
                })),
            };
        }

        if (write.kind === 'reorder') {
            return {
                ...sheet,
                sets: sheet.sets.map((set) => {
                    if (set.id !== write.setId) {
                        return set;
                    }

                    const byId = new Map(set.songs.map((song) => [song.id, song]));
                    const songs = write.setSongIds.flatMap((id) => byId.get(id) ?? []);

                    return songs.length === set.songs.length ? { ...set, songs } : set;
                }),
            };
        }

        if (write.kind === 'note') {
            return {
                ...sheet,
                sets: sheet.sets.map((set) => ({
                    ...set,
                    songs: set.songs.map((song) => (song.id === write.setSongId ? { ...song, note: write.note } : song)),
                })),
            };
        }

        if (write.kind === 'rub-out-part') {
            return {
                ...sheet,
                sets: sheet.sets.map((set) => ({
                    ...set,
                    songs: set.songs.map((song) => ({ ...song, slots: song.slots.filter((slot) => slot.id !== write.slotId) })),
                })),
            };
        }

        return sheet;
    });
}

export function useSetWrite(jamId: number, onProblem: (message: string) => void) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['set', jamId],
        mutationFn: (write: SetWrite) => send(queryClient, jamId, write),
        onMutate: async (write: SetWrite) => {
            await queryClient.cancelQueries({ queryKey: sheetKeys.jam(jamId) });
            const before = queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId));
            rubOutLocally(queryClient, jamId, write);

            return { before };
        },
        onSuccess: (set) => {
            if (set !== null) {
                putSet(queryClient, jamId, set);
            }
        },
        onError: (error, _write, context) => {
            if (isSetConflict(error)) {
                putSet(queryClient, jamId, error.body.data);
            } else if (context?.before) {
                queryClient.setQueryData(sheetKeys.jam(jamId), context.before);
            }
            onProblem(messageOf(error, "Couldn't save that."));
        },
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jam(jamId) });
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() });
        },
    });
}

/** Writes a new song into the songbook (or finds the one already there), with its Deezer id and length when it came from there. */
export function useAddToSongbook() {
    return useMutation({
        mutationKey: ['songbook', 'add'],
        mutationFn: async (song: { title: string; artist: string; deezer_id?: string; duration_seconds?: number | null }): Promise<SongbookSong> => {
            await ensureCsrfCookie();

            return unwrap(await api.POST('/songs', { body: song })).data;
        },
    });
}
