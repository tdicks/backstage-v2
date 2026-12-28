import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type SongbookSong = components['schemas']['SongbookSongResource'];
export type SongPage = components['schemas']['SongPageResource'];
export type SongbookTab = 'all' | 'tonight' | 'standards' | 'suggested' | 'yours';
/** A–Z by title, by artist, most performed first, or best known first (agreed 2026-12-22). */
export type SongbookOrder = 'az' | 'artist' | 'played' | 'known';
/** A first letter in the list and the page it starts on, for the letter rail. */
export type SongbookLetter = { letter: string; page: number };
export type SongbookCounts = { all: number; standards: number; yours: number; suggested: number | null; tonight: number | null };
/** Tonight's jam, on its day: how many people it counts, and whether that's who's here or who's going. */
export type SongbookTonight = { jam_id: number; name: string; people: number; counting: 'here' | 'going'; day_word: 'tonight' | 'today' };
export type SongPart = SongbookSong['parts'][number];

export const songbookPageKeys = {
    all: () => ['songbook-page'] as const,
    list: (tab: SongbookTab, search: string, order: SongbookOrder = 'az') => ['songbook-page', 'list', { tab, search, order }] as const,
    song: (songId: number) => ['songbook-page', 'song', songId] as const,
};

export type SongbookListPage = {
    songs: SongbookSong[];
    counts: SongbookCounts;
    tonight: SongbookTonight | null;
    letters: SongbookLetter[];
    total: number;
    lastPage: number;
    page: number;
};

/** The songbook, a page of 50 at a time, with each tab's size. */
export function songbookListOptions(tab: SongbookTab, search: string, order: SongbookOrder = 'az') {
    return infiniteQueryOptions({
        queryKey: songbookPageKeys.list(tab, search, order),
        queryFn: async ({ pageParam }): Promise<SongbookListPage> => {
            const result = unwrap(await api.GET('/songbook', { params: { query: { tab, search: search || undefined, order, page: pageParam } } }));

            return {
                songs: result.data,
                counts: result.meta.counts as SongbookCounts,
                tonight: (result.meta.tonight ?? null) as SongbookTonight | null,
                letters: result.meta.letters,
                total: result.meta.total as number,
                lastPage: result.meta.last_page as number,
                page: pageParam,
            };
        },
        initialPageParam: 1,
        getNextPageParam: (last) => (last.page < last.lastPage ? last.page + 1 : undefined),
        staleTime: 30_000,
    });
}

export function songPageOptions(songId: number) {
    return queryOptions({
        queryKey: songbookPageKeys.song(songId),
        queryFn: async (): Promise<SongPage> => unwrap(await api.GET('/songs/{song}', { params: { path: { song: songId } } })).data,
    });
}

export type SongWrite =
    | { kind: 'update'; title?: string; artist?: string }
    | { kind: 'usual-parts'; partIds: number[] }
    | { kind: 'my-parts'; partIds: number[] }
    | { kind: 'standard'; isStandard: boolean }
    | { kind: 'suggest' }
    | { kind: 'take-back' }
    | { kind: 'not-now' }
    | { kind: 'reopen' };

async function send(songId: number, write: SongWrite): Promise<SongPage> {
    await ensureCsrfCookie();
    const path = { params: { path: { song: songId } } };

    switch (write.kind) {
        case 'update':
            return unwrap(await api.PATCH('/songs/{song}', { ...path, body: { title: write.title, artist: write.artist } })).data;
        case 'usual-parts':
            return unwrap(await api.PUT('/songs/{song}/usual-parts', { ...path, body: { part_ids: write.partIds } })).data;
        case 'my-parts':
            return unwrap(await api.PUT('/songs/{song}/my-parts', { ...path, body: { part_ids: write.partIds } })).data;
        case 'standard':
            return write.isStandard
                ? unwrap(await api.PUT('/songs/{song}/standard', path)).data
                : unwrap(await api.DELETE('/songs/{song}/standard', path)).data;
        case 'suggest':
            return unwrap(await api.POST('/songs/{song}/suggestions', path)).data;
        case 'take-back':
            return unwrap(await api.DELETE('/songs/{song}/suggestions', path)).data;
        case 'not-now':
            return unwrap(await api.POST('/songs/{song}/suggestions/not-now', path)).data;
        case 'reopen':
            return unwrap(await api.POST('/songs/{song}/suggestions/reopen', path)).data;
    }
}

/** Every change to one song, one at a time and in order, each putting the song's page back as the server has it. */
export function useSongWrite(songId: number) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationKey: ['song', songId],
        scope: { id: `song-${songId}` },
        mutationFn: (write: SongWrite) => send(songId, write),
        onSuccess: (song) => queryClient.setQueryData(songbookPageKeys.song(songId), song),
        onSettled: () => queryClient.invalidateQueries({ queryKey: [...songbookPageKeys.all(), 'list'] }),
    });
}

/** Writes a song at the end of one of your sets; resolves with the new set song's id, for Undo. */
export async function addToSet(setId: number, songId: number, title: string): Promise<number | null> {
    await ensureCsrfCookie();
    const set = unwrap(await api.POST('/sets/{set}/songs', { params: { path: { set: setId } }, body: { song_id: songId } })).data;
    const ids = set.songs.filter((song) => song.title === title).map((song) => song.id);

    return ids.length > 0 ? Math.max(...ids) : null;
}

export async function rubOutSetSong(setSongId: number): Promise<void> {
    await ensureCsrfCookie();
    await api.DELETE('/set-songs/{setSong}', { params: { path: { setSong: setSongId } } });
}

/** Starts a set at the jam with this song on it; resolves with the new set's id, for Undo. */
export async function startSetWith(jamId: number, songId: number): Promise<number> {
    await ensureCsrfCookie();
    const set = unwrap(await api.POST('/jams/{jam}/sets', { params: { path: { jam: jamId } } })).data;
    unwrap(await api.POST('/sets/{set}/songs', { params: { path: { set: set.id } }, body: { song_id: songId } }));

    return set.id;
}

export async function rubOutSet(setId: number): Promise<void> {
    await ensureCsrfCookie();
    await api.DELETE('/sets/{set}', { params: { path: { set: setId } } });
}
