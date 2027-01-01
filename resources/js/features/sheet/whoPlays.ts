import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ensureCsrfCookie, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { findSlot, isSlotConflict, messageOf, patchSlot, sheetKeys, slotWritesScope, type JamSheet, type SheetSlot } from './queries';

export type QuickPick = components['schemas']['QuickPickResource'];
/** A part a swap or a move took someone off, for Undo. */
export type FreedPart = { id: number; part: string };
/** The server's slot, plus what a swap freed (`freed`) or an Undo couldn't give back (`not_back`). */
export type WhoPlaysResult = SheetSlot & { freed?: FreedPart[]; not_back?: string[] };
export type SlotAsk = SheetSlot['asks'][number];
export type SwapAsk = SheetSlot['swap_asks'][number];

/** Up to four members to suggest for a part, each with a few words on why. */
export function quickPicksOptions(slotId: number) {
    return queryOptions({
        queryKey: ['slots', slotId, 'picks'] as const,
        queryFn: async (): Promise<QuickPick[]> => unwrap(await api.GET('/slots/{slot}/picks', { params: { path: { slot: slotId } } })).data,
        staleTime: 60_000,
    });
}

/** Who's been asked, or who's asking, in words: "Jo", "Jo & Priya", "Jo +2". */
export function askedNames(asks: readonly (SlotAsk | SwapAsk)[]): string {
    const [first, second] = asks;

    if (first === undefined) {
        return '';
    }

    if (asks.length === 1) {
        return first.person.name;
    }

    return asks.length === 2 && second ? `${first.person.name} & ${second.person.name}` : `${first.person.name} +${asks.length - 1}`;
}

export type WhoPlaysWrite =
    | { kind: 'put-on'; slotId: number; personId: number }
    | { kind: 'write-in'; slotId: number; name: string }
    | { kind: 'ask'; slotId: number; personId: number }
    | { kind: 'stop-asking'; slotId: number; askId: number }
    | { kind: 'ask-again'; slotId: number; askId: number }
    | { kind: 'accept'; slotId: number; askId: number }
    | { kind: 'decline'; slotId: number; askId: number }
    | { kind: 'take-off'; slotId: number }
    | { kind: 'ask-to-swap'; slotId: number }
    | { kind: 'stop-asking-to-swap'; slotId: number; swapAskId: number }
    | { kind: 'ask-to-swap-again'; slotId: number; swapAskId: number }
    | { kind: 'let-have'; slotId: number; swapAskId: number }
    | { kind: 'keep'; slotId: number; swapAskId: number }
    | { kind: 'take-back'; slotId: number; swapAskId: number }
    | { kind: 'swap-to'; slotId: number }
    | { kind: 'swap-back'; slotId: number; freed: number[] }
    | { kind: 'interest' | 'not-interested'; slotId: number };

async function send(sheet: JamSheet | undefined, write: WhoPlaysWrite): Promise<WhoPlaysResult> {
    await ensureCsrfCookie();
    const version = findSlot(sheet, write.slotId)?.version ?? 1;
    const slot = { params: { path: { slot: write.slotId } } };

    switch (write.kind) {
        case 'put-on': {
            const { data, meta } = unwrap(await api.POST('/slots/{slot}/put-on', { ...slot, body: { version, person_id: write.personId } }));

            return { ...data, freed: meta?.freed ?? [] };
        }
        case 'swap-to': {
            const { data, meta } = unwrap(await api.POST('/slots/{slot}/sign-up', { ...slot, body: { version, swap: true } }));

            return { ...data, freed: meta?.freed ?? [] };
        }
        case 'swap-back': {
            const { data, meta } = unwrap(await api.POST('/slots/{slot}/swap-back', { ...slot, body: { version, freed: write.freed } }));

            return { ...data, not_back: meta?.not_back ?? [] };
        }
        case 'write-in':
            return unwrap(await api.POST('/slots/{slot}/put-on', { ...slot, body: { version, guest_name: write.name } })).data;
        case 'ask':
            return unwrap(await api.POST('/slots/{slot}/asks', { ...slot, body: { person_id: write.personId } })).data;
        case 'take-off':
            return unwrap(await api.POST('/slots/{slot}/take-name-off', { ...slot, body: { version } })).data;
        case 'stop-asking':
            return unwrap(await api.DELETE('/slot-asks/{slotAsk}', { params: { path: { slotAsk: write.askId } } })).data;
        case 'ask-again':
            return unwrap(await api.POST('/slot-asks/{slotAsk}/restore', { params: { path: { slotAsk: write.askId } } })).data;
        case 'accept':
            return unwrap(await api.POST('/slot-asks/{slotAsk}/accept', { params: { path: { slotAsk: write.askId } } })).data;
        case 'decline':
            return unwrap(await api.POST('/slot-asks/{slotAsk}/decline', { params: { path: { slotAsk: write.askId } } })).data;
        case 'ask-to-swap':
            return unwrap(await api.POST('/slots/{slot}/swap-asks', slot)).data;
        case 'stop-asking-to-swap':
            return unwrap(await api.DELETE('/swap-asks/{swapAsk}', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'ask-to-swap-again':
            return unwrap(await api.POST('/swap-asks/{swapAsk}/restore', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'let-have':
            return unwrap(await api.POST('/swap-asks/{swapAsk}/accept', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'keep':
            return unwrap(await api.POST('/swap-asks/{swapAsk}/decline', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'take-back':
            return unwrap(await api.POST('/swap-asks/{swapAsk}/take-back', { params: { path: { swapAsk: write.swapAskId } } })).data;
        case 'interest':
            return unwrap(await api.POST('/slots/{slot}/interest', slot)).data;
        case 'not-interested':
            return unwrap(await api.DELETE('/slots/{slot}/interest', slot)).data;
    }
}

/**
 * Choosing who plays a part (put on, write in, ask, stop asking, take off), answering an ask, and
 * asking for someone else's part ("Ask Jo for bass") and answering that ("Let Sam have it").
 * Withdrawing or declining an ask takes it off the sheet at once; everything settles with the
 * server's slot. On a 409 the slot shows as it is now and `onProblem` says why ("Priya got there first").
 */
export function useWhoPlays(jamId: number, onProblem: (message: string) => void) {
    const queryClient = useQueryClient();
    const sheetOf = () => queryClient.getQueryData<JamSheet>(sheetKeys.jam(jamId));

    return useMutation({
        mutationKey: ['who-plays', jamId],
        scope: { id: slotWritesScope(jamId) },
        mutationFn: (write: WhoPlaysWrite) => send(sheetOf(), write),
        onMutate: async (write: WhoPlaysWrite) => {
            await queryClient.cancelQueries({ queryKey: sheetKeys.jam(jamId) });
            const before = findSlot(sheetOf(), write.slotId);

            if (write.kind === 'stop-asking' || write.kind === 'decline') {
                patchSlot(queryClient, jamId, write.slotId, (slot) => ({ ...slot, asks: slot.asks.filter((ask) => ask.id !== write.askId) }));
            }

            if (write.kind === 'stop-asking-to-swap' || write.kind === 'keep') {
                patchSlot(queryClient, jamId, write.slotId, (slot) => ({ ...slot, swap_asks: slot.swap_asks.filter((ask) => ask.id !== write.swapAskId) }));
            }

            return { before };
        },
        onSuccess: ({ freed: _freed, not_back: _notBack, ...slot }) => patchSlot(queryClient, jamId, slot.id, () => slot),
        onError: (error, write, context) => {
            if (isSlotConflict(error)) {
                patchSlot(queryClient, jamId, write.slotId, () => error.body.data);
                onProblem(error.body.message);

                return;
            }

            const before = context?.before;
            if (before) {
                patchSlot(queryClient, jamId, write.slotId, () => before);
            }
            onProblem(messageOf(error, "Couldn't save that."));
        },
        onSettled: async () => {
            void queryClient.invalidateQueries({ queryKey: sheetKeys.jams() });
            // Every part's suggestions: someone put on one part can be the reason on another (agreed 2026-12-27).
            void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] === 'slots' && query.queryKey[2] === 'picks' });
            void queryClient.invalidateQueries({ queryKey: ['home'] });
            void queryClient.invalidateQueries({ queryKey: ['sets'] });
            await queryClient.invalidateQueries({ queryKey: sheetKeys.jam(jamId) });
        },
    });
}
