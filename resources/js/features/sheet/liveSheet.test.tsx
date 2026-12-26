import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Slot } from '@/components/Slot';
import { UndoProvider } from '@/components/UndoToast';
import { resetLive, setConnectionForTests } from '@/lib/realtime/echo';
import { createTestQueryClient } from '@/lib/test/render';
import { ConnectionNotice, CONNECTED_AGAIN_MS, NO_CONNECTION_AFTER_MS } from './ConnectionNotice';
import { changedSlots, channelOf, LiveSheetProvider, TINT_MS, useLiveSheet, useTakenWhileOpen } from './liveSheet';
import { sheetKeys, useUndoUnlessChanged, type JamSheet, type SheetSlot } from './queries';
import { SongNoteLine } from './SongNote';

type Handler = (payload: never) => void;

/** A stand-in for Echo's presence channel: records handlers so tests can play events in. */
const channel = {
    handlers: {} as Record<string, Handler>,
    whispers: [] as unknown[],
    here(handler: Handler) {
        this.handlers.here = handler;
        return this;
    },
    joining(handler: Handler) {
        this.handlers.joining = handler;
        return this;
    },
    leaving(handler: Handler) {
        this.handlers.leaving = handler;
        return this;
    },
    listenForWhisper(name: string, handler: Handler) {
        this.handlers[`whisper:${name}`] = handler;
        return this;
    },
    listen(name: string, handler: Handler) {
        this.handlers[name] = handler;
        return this;
    },
    whisper(_name: string, payload: unknown) {
        this.whispers.push(payload);
    },
};

/** The channels joined, in order. */
const joined: string[] = [];

vi.mock('@/lib/realtime/echo', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/realtime/echo')>();

    return {
        ...actual,
        getEcho: () => ({
            join: (name: string) => {
                joined.push(name);
                return channel;
            },
            leave: () => {},
        }),
    };
});

/** Just enough of a sheet for the live layer: sets with songs with notes. */
function sheet(sets: { id: number; name: string; slots: { id: number; person: number | null }[] }[]): JamSheet {
    return {
        id: 3,
        sets: sets.map((set) => ({
            id: set.id,
            name: set.name,
            songs: [
                {
                    id: set.id * 10,
                    slots: set.slots.map((slot) => ({
                        id: slot.id,
                        part: { id: 1, name: 'Bass', short_name: null },
                        person: slot.person === null ? null : { id: slot.person, name: `Person ${slot.person}` },
                    })),
                },
            ],
        })),
    } as unknown as JamSheet;
}

describe('which channel a sheet listens on', () => {
    it("is the jam's for a jam's sheet, and the set's own for a planned set's page", () => {
        expect(channelOf(3)).toBe('jam.3');
        expect(channelOf(-5)).toBe('set.5');

        const queryClient = createTestQueryClient();
        joined.length = 0;
        render(
            <QueryClientProvider client={queryClient}>
                <UndoProvider>
                    <LiveSheetProvider jamId={-5} me={{ id: 1, name: 'Sam' }}>
                        <p>Soul corner</p>
                    </LiveSheetProvider>
                </UndoProvider>
            </QueryClientProvider>,
        );

        expect(joined).toEqual(['set.5']);
    });
});

describe('which notes changed', () => {
    it('picks out notes with a different name on them, and new notes', () => {
        const before = sheet([
            {
                id: 1,
                name: 'Soul corner',
                slots: [
                    { id: 1, person: null },
                    { id: 2, person: 7 },
                ],
            },
        ]);
        const after = sheet([
            {
                id: 1,
                name: 'Soul corner',
                slots: [
                    { id: 1, person: 8 },
                    { id: 2, person: 7 },
                    { id: 3, person: null },
                ],
            },
        ]);

        expect(changedSlots(before, after)).toEqual([1, 3]);
        expect(changedSlots(before, before)).toEqual([]);
    });

    it('tints a changed note', () => {
        render(<Slot part="Bass" state="someone" name="Sam" isChanged />);

        expect(screen.getByRole('group', { name: 'Bass, Sam' })).toHaveClass('note-changed');
    });
});

describe('the live sheet', () => {
    function Probe() {
        const live = useLiveSheet();

        return (
            <>
                <p>Editing: {live.editorsOf(1).join(', ') || 'nobody'}</p>
                <p>Changed: {[1, 2].filter((id) => live.isChanged(id)).join(', ') || 'nothing'}</p>
                <button type="button" onClick={() => live.reportEditing(1, true)}>
                    Open set 1
                </button>
            </>
        );
    }

    function renderLive(start: JamSheet, next: JamSheet) {
        const queryClient = createTestQueryClient();
        queryClient.setQueryDefaults(sheetKeys.jam(3), { queryFn: () => next });
        queryClient.setQueryData(sheetKeys.jam(3), start);

        render(
            <QueryClientProvider client={queryClient}>
                <UndoProvider>
                    <LiveSheetProvider jamId={3} me={{ id: 1, name: 'You' }}>
                        <Probe />
                    </LiveSheetProvider>
                </UndoProvider>
            </QueryClientProvider>,
        );

        return queryClient;
    }

    beforeEach(() => {
        channel.handlers = {};
        channel.whispers = [];
    });

    it('shows who else is editing a set, and tells others when you are', async () => {
        const start = sheet([{ id: 1, name: 'Soul corner', slots: [] }]);
        renderLive(start, start);

        act(() => (channel.handlers['whisper:editing'] as (payload: unknown) => void)({ id: 2, name: 'Jo', setIds: [1] }));
        expect(screen.getByText('Editing: Jo')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Open set 1' }));
        expect(channel.whispers.at(-1)).toEqual({ id: 1, name: 'You', setIds: [1] });

        act(() => (channel.handlers.leaving as (payload: unknown) => void)({ id: 2, name: 'Jo' }));
        expect(screen.getByText('Editing: nobody')).toBeInTheDocument();
    });

    it('tints the notes someone else changed, briefly', async () => {
        const start = sheet([
            {
                id: 1,
                name: 'Soul corner',
                slots: [
                    { id: 1, person: null },
                    { id: 2, person: 7 },
                ],
            },
            { id: 2, name: 'Funk hour', slots: [] },
        ]);
        const next = sheet([
            {
                id: 1,
                name: 'Soul corner',
                slots: [
                    { id: 1, person: 8 },
                    { id: 2, person: 7 },
                ],
            },
        ]);
        renderLive(start, next);
        vi.useFakeTimers({ shouldAdvanceTime: true });
        await act(async () => (channel.handlers['.sheet.changed'] as (payload: unknown) => void)({ jam_id: 3, by: { id: 5, name: 'Hana' } }));

        expect(await screen.findByText('Changed: 1')).toBeInTheDocument();

        await act(async () => vi.advanceTimersByTime(TINT_MS + 10));
        expect(screen.getByText('Changed: nothing')).toBeInTheDocument();
        vi.useRealTimers();
    });

    it("doesn't mark your own changes, from another phone or tab", async () => {
        const start = sheet([{ id: 1, name: 'Soul corner', slots: [{ id: 1, person: null }] }]);
        const next = sheet([{ id: 1, name: 'Soul corner', slots: [{ id: 1, person: 8 }] }]);
        const queryClient = renderLive(start, next);

        await act(async () => (channel.handlers['.sheet.changed'] as (payload: unknown) => void)({ jam_id: 3, by: { id: 1, name: 'You' } }));

        expect(queryClient.getQueryData<JamSheet>(sheetKeys.jam(3))?.sets[0]?.songs[0]?.slots[0]?.person?.id).toBe(8);
        expect(screen.getByText('Changed: nothing')).toBeInTheDocument();
    });

    it('closes a set you have open when someone deletes it, saying who', async () => {
        const start = sheet([{ id: 1, name: 'Soul corner', slots: [] }]);
        renderLive(start, sheet([]));
        await userEvent.click(screen.getByRole('button', { name: 'Open set 1' }));

        await act(async () => (channel.handlers['.sheet.changed'] as (payload: unknown) => void)({ jam_id: 3, by: { id: 5, name: 'Hana' } }));

        expect(await screen.findByText('Hana deleted Soul corner')).toBeInTheDocument();
    });
});

describe('typing in a box someone else saves', () => {
    it("keeps what you've typed and asks whose words to keep", async () => {
        const onSave = vi.fn();
        const { rerender } = render(<SongNoteLine songTitle="Valerie" note="In A" onSave={onSave} />);
        const box = screen.getByRole('textbox', { name: 'Note on Valerie' });

        await userEvent.click(box);
        await userEvent.type(box, ', slow');
        rerender(<SongNoteLine songTitle="Valerie" note="In B flat" onSave={onSave} />);

        expect(box).toHaveValue('In A, slow');
        expect(screen.getByText('Someone just changed this to “In B flat”.')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Use theirs' }));

        expect(box).toHaveValue('In B flat');
        expect(onSave).not.toHaveBeenCalled();
    });

    it('saves yours when you keep it', async () => {
        const onSave = vi.fn();
        const { rerender } = render(<SongNoteLine songTitle="Valerie" note="In A" onSave={onSave} />);
        const box = screen.getByRole('textbox', { name: 'Note on Valerie' });

        await userEvent.click(box);
        await userEvent.type(box, ', slow');
        rerender(<SongNoteLine songTitle="Valerie" note="In B flat" onSave={onSave} />);
        await userEvent.click(screen.getByRole('button', { name: 'Keep yours' }));

        expect(onSave).toHaveBeenCalledWith('In A, slow');
    });

    it("just shows the new words when you weren't typing", () => {
        const { rerender } = render(<SongNoteLine songTitle="Valerie" note="In A" onSave={() => {}} />);
        rerender(<SongNoteLine songTitle="Valerie" note="In B flat" onSave={() => {}} />);

        expect(screen.getByRole('textbox', { name: 'Note on Valerie' })).toHaveValue('In B flat');
        expect(screen.queryByText(/just changed this/)).not.toBeInTheDocument();
    });
});

describe('the connection notice', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        resetLive();
    });

    it("says nothing for a blip, says so after a while, then that it's back", () => {
        act(() => setConnectionForTests('connected'));
        render(<ConnectionNotice updatedAt={new Date('2026-12-21T21:41:00').getTime()} />);

        act(() => setConnectionForTests('connecting'));
        act(() => vi.advanceTimersByTime(NO_CONNECTION_AFTER_MS - 1_000));
        expect(screen.queryByRole('status')).not.toBeInTheDocument();

        act(() => vi.advanceTimersByTime(1_000));
        expect(screen.getByRole('status')).toHaveTextContent('No connection · last updated 21:41');

        act(() => setConnectionForTests('connected'));
        expect(screen.getByRole('status')).toHaveTextContent('Connected again');

        act(() => vi.advanceTimersByTime(CONNECTED_AGAIN_MS));
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it("never shows when live updates aren't set up", () => {
        render(<ConnectionNotice updatedAt={Date.now()} />);
        act(() => vi.advanceTimersByTime(NO_CONNECTION_AFTER_MS * 2));

        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
});

describe('Undo on a note someone has changed since', () => {
    function wrapper({ children }: { children: ReactNode }) {
        return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    }
    let queryClient = createTestQueryClient();

    it("doesn't overwrite whoever's on it now, and says why", () => {
        queryClient = createTestQueryClient();
        queryClient.setQueryData(sheetKeys.jam(3), sheet([{ id: 1, name: 'Soul corner', slots: [{ id: 1, person: 8 }] }]));
        const tell = vi.fn();
        const undo = vi.fn();
        const { result } = renderHook(() => useUndoUnlessChanged(3, tell), { wrapper });

        result.current(1, null, undo)();

        expect(undo).not.toHaveBeenCalled();
        expect(tell).toHaveBeenCalledWith('Person 8’s on bass now, so that can’t go back');

        result.current(1, 8, undo)();
        expect(undo).toHaveBeenCalledOnce();
    });
});

describe('useTakenWhileOpen', () => {
    const drums = (person: SheetSlot['person']) => ({ id: 4, part: { id: 1, name: 'Drums', short_name: null }, person, asks: [] }) as unknown as SheetSlot;
    const sam = { id: 9, name: 'Sam', kind: 'someone', photo_url: null, attendance: null, is_here: false } as const;
    const you = { id: 1, name: 'You', kind: 'you', photo_url: null, attendance: null, is_here: false } as const;

    it('says who took the part you had open, once the change is theirs', () => {
        const onTaken = vi.fn();
        const { rerender } = renderHook(({ slot, isChanged }) => useTakenWhileOpen(slot, isChanged, onTaken), {
            initialProps: { slot: drums(null) as SheetSlot | undefined, isChanged: false },
        });

        // The sheet refetches first, then the tint says someone else did it.
        rerender({ slot: drums(sam), isChanged: false });
        expect(onTaken).not.toHaveBeenCalled();
        rerender({ slot: drums(sam), isChanged: true });

        expect(onTaken).toHaveBeenCalledExactlyOnceWith('Sam');
    });

    it('stays quiet for your own picks and for parts that were already taken', () => {
        const onTaken = vi.fn();
        const { rerender } = renderHook(({ slot, isChanged }) => useTakenWhileOpen(slot, isChanged, onTaken), {
            initialProps: { slot: drums(null) as SheetSlot | undefined, isChanged: false },
        });

        rerender({ slot: drums(you), isChanged: true });
        rerender({ slot: undefined, isChanged: false });
        rerender({ slot: drums(sam), isChanged: true });

        expect(onTaken).not.toHaveBeenCalled();
    });
});
