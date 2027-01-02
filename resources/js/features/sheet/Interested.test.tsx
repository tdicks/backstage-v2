import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UndoProvider } from '@/components/UndoToast';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { JamSheetView } from './JamSheetView';
import { sheetKeys, type JamSheet, type SheetSlot } from './queries';

type Person = NonNullable<SheetSlot['person']>;

const you: Person = { id: 7, name: 'You', kind: 'you', photo_url: null, attendance: null, is_here: false };
const priya: Person = { id: 2, name: 'Priya', kind: 'someone', photo_url: null, attendance: null, is_here: false };
const sam: Person = { id: 3, name: 'Sam', kind: 'someone', photo_url: null, attendance: null, is_here: false };
const lee: Person = { id: 4, name: 'Lee', kind: 'someone', photo_url: null, attendance: null, is_here: false };

function slot(id: number, part: string, person: Person | null, interested: Person[] = []): SheetSlot {
    return {
        id,
        version: 1,
        part: { id, name: part, short_name: null },
        person,
        asks: [],
        swap_asks: [],
        interested,
        abilities: { sign_up: person === null, swap_to: false, take_name_off: false, ask_to_swap: person !== null, show_interest: true },
        ask_to_swap_refusal: null,
        would_free: [],
    };
}

function sheetWith(slots: SheetSlot[]): JamSheet {
    return {
        id: 3,
        version: 1,
        name: 'Friday jam',
        starts_on: '2027-01-09',
        start_time: null,
        day_word: 'tonight',
        end_time: null,
        venue: null,
        display: null,
        description: null,
        status: 'upcoming',
        is_taking_names: true,
        host: lee,
        your_attendance: null,
        your_arriving_at: null,
        your_check_in: null,
        door: null,
        going: { count: 0, people: [] },
        abilities: {
            set_attendance: true,
            check_in: false,
            check_in_others: false,
            write_in_guest: false,
            update: false,
            delete: false,
            start_set: false,
            start_jam: false,
            finish_jam: false,
            reopen_jam: false,
            move_on: false,
            arrange: false,
            plan: false,
            aim: false,
        },
        timings: null,
        tonight: null,
        plan: null,
        answers: null,
        sets: [
            {
                id: 1,
                version: 1,
                name: 'Early doors',
                aimed_at: null,
                is_featured: false,
                mark: null,
                free_jam: null,
                is_taking_names: true,
                is_taking_names_on_set: true,
                is_looking_for_performers: false,
                description: null,
                owner: priya,
                helpers: [],
                edit_as: null,
                is_planned: false,
                jam_id: 3,
                abilities: {
                    manage: false,
                    rename: false,
                    manage_helpers: false,
                    hand_over: false,
                    leave: false,
                    tick_off: false,
                    ask_to_play: false,
                    reset_played: false,
                    put_on_jam: false,
                    take_off_jam: false,
                    feature: false,
                    aim: false,
                    look_for_performers: false,
                },
                songs: [
                    {
                        id: 11,
                        song_id: 1011,
                        title: 'Valerie',
                        artist: 'Amy Winehouse',
                        note: null,
                        lyrics_url: 'https://genius.com/search?q=Valerie',
                        tab_url: 'https://www.songsterr.com/?pattern=Valerie',
                        play_url: '#',
                        played_at: null,
                        is_skipped: false,
                        slots,
                    },
                ],
            },
        ],
    };
}

type Call = { url: string; method: string };

let calls: Call[];
let answer: SheetSlot;
let shownSheet: JamSheet;

beforeEach(() => {
    calls = [];
    document.cookie = 'XSRF-TOKEN=test';
    vi.stubGlobal('fetch', async (request: Request) => {
        calls.push({ url: request.url, method: request.method });

        const data = request.method === 'GET' ? shownSheet : answer;

        return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
});

afterEach(() => vi.unstubAllGlobals());

async function renderSheet(shown: JamSheet) {
    shownSheet = shown;
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(sheetKeys.jam(shown.id), shown);
    await renderWithProviders(
        <UndoProvider>
            <JamSheetView jamId={shown.id} />
        </UndoProvider>,
        { queryClient },
    );
}

const writes = () => calls.filter((call) => call.method !== 'GET');

describe('Interested in a part (agreed 2026-12-21, mock-up refreshed 2027-01-01)', () => {
    it('shows how many are interested on each note, and “You’re interested” on yours', async () => {
        await renderSheet(sheetWith([slot(1, 'Vocals', priya, [sam, lee]), slot(2, 'Keys', null, [you]), slot(3, 'Drums', null)]));

        expect(screen.getByRole('button', { name: /^Priya on vocals, Valerie: ask for vocals, 2 interested$/ })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for keys on Valerie, You’re interested' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign up for drums on Valerie' })).toBeInTheDocument();
    });

    it('offers I’m interested on a free part beside Take it, and says who else is', async () => {
        const drums = slot(3, 'Drums', null, [sam]);
        answer = { ...drums, interested: [sam, you] };
        await renderSheet(sheetWith([drums]));

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for drums on Valerie, 1 interested' }));
        const line = screen.getByRole('group', { name: 'Drums on Valerie is free' });
        expect(within(line).getByText('Sam is interested')).toBeInTheDocument();
        expect(within(line).getByRole('button', { name: 'Take drums on Valerie' })).toBeInTheDocument();
        await userEvent.click(within(line).getByRole('button', { name: 'I’m interested in drums on Valerie' }));

        await vi.waitFor(() => expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/slots/3/interest'), method: 'POST' }]));
        expect(await screen.findByText('You’re interested in drums on Valerie')).toBeInTheDocument();
        expect(screen.queryByRole('group', { name: 'Drums on Valerie is free' })).toBeNull();
    });

    it('offers Not interested now on a free part you are interested in', async () => {
        const keys = slot(2, 'Keys', null, [you]);
        answer = { ...keys, interested: [] };
        await renderSheet(sheetWith([keys]));

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for keys on Valerie, You’re interested' }));
        const line = screen.getByRole('group', { name: "You're interested in keys" });
        expect(within(line).getByText("Everyone can see you might play it. You'll hear if it's still free nearer the jam.")).toBeInTheDocument();
        expect(within(line).getByRole('button', { name: 'Take keys on Valerie' })).toBeInTheDocument();
        await userEvent.click(within(line).getByRole('button', { name: 'Not interested in keys on Valerie now' }));

        await vi.waitFor(() => expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/slots/2/interest'), method: 'DELETE' }]));
        expect(await screen.findByText('Not interested in keys on Valerie now')).toBeInTheDocument();
    });

    it('offers I’m interested on a taken part beside Ask, and names who else is', async () => {
        const vocals = slot(1, 'Vocals', priya, [sam, lee]);
        answer = { ...vocals, interested: [sam, lee, you] };
        await renderSheet(sheetWith([vocals]));

        await userEvent.click(screen.getByRole('button', { name: /^Priya on vocals, Valerie: ask for vocals/ }));
        const line = screen.getByRole('group', { name: "Priya's on vocals" });
        expect(within(line).getByText('Sam and Lee are interested')).toBeInTheDocument();
        expect(within(line).getByRole('button', { name: 'Ask Priya for vocals on Valerie' })).toBeInTheDocument();
        await userEvent.click(within(line).getByRole('button', { name: 'I’m interested in vocals on Valerie' }));

        await vi.waitFor(() => expect(writes()).toEqual([{ url: expect.stringContaining('/api/v1/slots/1/interest'), method: 'POST' }]));
    });
});
