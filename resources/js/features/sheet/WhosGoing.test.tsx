import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { GoingLine, type Going } from './GoingLine';
import type { JamGoing } from './queries';
import { WhosGoingView } from './WhosGoingView';

const person = (id: number, name: string, kind: 'someone' | 'former' | 'you' = 'someone') => ({
    id,
    name,
    kind,
    photo_url: null,
    attendance: null,
    is_here: false,
});
const names = ['Ana Ruiz', 'Ben Ode', 'Cara Tan', 'Dev Patel', 'Eli Shaw', 'Fay Kerr', 'Gus Lowe', 'Hal Ince', 'Isla Grant', 'Jo Bell'];
const going = (count: number, people = names): Going => ({
    count,
    people: people.map((name, index) => ({ person: person(index + 1, name), arriving_at: null })),
});

async function renderLine(line: Going, answer: 'coming' | null = 'coming') {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['me'], { name: 'Jo Rivers', photo_url: null });
    await renderWithProviders(<GoingLine jamId={4} from="Home" answer={answer} going={line} isFinished={false} canAnswer={true} onChange={() => {}} />, {
        queryClient,
    });
}

describe('Who’s going (agreed 2026-12-28)', () => {
    it('unfolds the faces and count to the names, you first, each opening their card', async () => {
        await renderLine(going(3, ['Ana Ruiz', 'Ben Ode']));

        const toggle = screen.getByRole('button', { name: '3 going' });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(toggle);

        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        const list = within(screen.getByRole('list'));
        expect(list.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['JRYou', 'ARAna Ruiz', 'BOBen Ode']);
        expect(list.getByRole('link', { name: 'Ana Ruiz' })).toHaveAttribute('href', '/people/1');
        expect(screen.queryByRole('link', { name: /All 3 going/ })).not.toBeInTheDocument();

        await userEvent.click(toggle);
        expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });

    it('stops at ten names, then links to the page of everyone', async () => {
        await renderLine(going(18));

        await userEvent.click(screen.getByRole('button', { name: '18 going' }));

        expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(10);
        expect(screen.queryByText('Jo Bell')).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'All 18 going ›' })).toHaveAttribute('href', '/jams/4/going');
    });

    it('says when nobody has, with nothing to unfold', async () => {
        await renderLine({ count: 0, people: [] }, null);

        expect(screen.getByText('Nobody’s said yet')).toBeInTheDocument();
        expect(screen.getAllByRole('button').filter((button) => button.hasAttribute('aria-expanded'))).toEqual([]);
    });

    it('lists everyone going with their parts and times, filtered by a part', async () => {
        const data: JamGoing = {
            jam: { id: 4, name: 'Friday jam', starts_on: '2027-01-08' },
            people: [
                { person: person(9, 'Jo Rivers', 'you'), parts: ['Bass', 'Vocals'], arriving_at: '21:00' },
                { person: person(1, 'Ana Ruiz'), parts: ['Vocals'], arriving_at: null },
                { person: person(2, 'Ben Ode'), parts: ['Drums'], arriving_at: '20:30' },
                { person: person(3, 'Old Name', 'former'), parts: [], arriving_at: null },
            ],
        };
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(['jam', 4, 'going'], data);
        function Page() {
            const [part, setPart] = useState<string | null>(null);

            return <WhosGoingView jamId={4} part={part} onPart={setPart} />;
        }
        await renderWithProviders(<Page />, { queryClient });

        const pills = within(screen.getByRole('tablist', { name: 'Parts' })).getAllByRole('tab');
        expect(pills.map((pill) => pill.textContent)).toEqual(['Everyone, 4', 'Vocals, 2', 'Bass, 1', 'Drums, 1']);
        expect(screen.getByText('4 going')).toBeInTheDocument();
        const rows = screen.getAllByRole('listitem');
        expect(rows[0]).toHaveTextContent('YouBass · Vocalsfrom about 9pm');
        expect(within(rows[2]!).getByRole('link', { name: 'Ben Ode' })).toHaveAttribute('href', '/people/2');
        expect(within(rows[3]!).queryByRole('link')).toBeNull();

        await userEvent.click(pills[3]!);
        expect(screen.getByText('1 going who play drums')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
});
