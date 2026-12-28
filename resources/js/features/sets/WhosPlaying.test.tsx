import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import type { SetPlaying } from './queries';
import { WhosPlayingView } from './WhosPlayingView';

const person = (id: number, name: string, kind: 'someone' | 'you' = 'someone') => ({ id, name, kind, photo_url: null, attendance: null, is_here: false });

describe('Who’s playing (agreed 2026-12-28)', () => {
    it('lists who runs the set first, with what each is on, filtered by a part', async () => {
        const data: SetPlaying = {
            set: { id: 2, name: 'Pop punk' },
            songs_count: 6,
            people: [
                { person: person(1, 'Sofie Wren'), role: 'runs', parts: [{ part: 'Vocals', songs: 4 }] },
                {
                    person: person(9, 'Jo Rivers', 'you'),
                    role: null,
                    parts: [
                        { part: 'Keys', songs: 2 },
                        { part: 'Vocals', songs: 1 },
                    ],
                },
                { person: person(3, 'Ben Ode'), role: null, parts: [{ part: 'Drums', songs: 1 }] },
                { person: person(4, 'Zed Moss'), role: 'collaborator', parts: [] },
            ],
        };
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(['set', 2, 'playing'], data);
        function Page() {
            const [part, setPart] = useState<string | null>(null);

            return <WhosPlayingView setId={2} part={part} onPart={setPart} />;
        }
        await renderWithProviders(<Page />, { queryClient });

        expect(screen.getByRole('link', { name: 'Pop punk ›' })).toHaveAttribute('href', '/sets/2');
        const pills = within(screen.getByRole('tablist', { name: 'Parts' })).getAllByRole('tab');
        expect(pills.map((pill) => pill.textContent)).toEqual(['Everyone, 4', 'Vocals, 2', 'Drums, 1', 'Keys, 1']);
        expect(screen.getByText('4 people · 6 songs')).toBeInTheDocument();
        const rows = screen.getAllByRole('listitem');
        expect(rows[0]).toHaveTextContent('Sofie WrenRuns the set · Vocals on 4 songs');
        expect(rows[1]).toHaveTextContent('YouKeys on 2 songs · Vocals on 1');
        expect(rows[3]).toHaveTextContent('Zed MossCollaborator');
        expect(within(rows[2]!).getByRole('link', { name: 'Ben Ode' })).toHaveAttribute('href', '/people/3');

        await userEvent.click(pills[1]!);
        expect(screen.getByText('2 people on vocals')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });
});
