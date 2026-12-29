import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createTestQueryClient, renderWithProviders } from '@/lib/test/render';
import { PeopleView } from './PeopleView';
import { PersonCardView } from './PersonCardView';
import { peopleKeys, type DirectoryPerson, type PersonCard } from './queries';

const people: DirectoryPerson[] = [
    { id: 3, name: 'Lee Morgan', is_you: false, is_hidden: false, photo_url: null, bio: null, parts: [] },
    {
        id: 2,
        name: 'Priya Shah',
        is_you: false,
        is_hidden: false,
        photo_url: '/api/v1/people/2/photo?v=a',
        bio: 'Soul, funk and anything with a key change.',
        parts: ['Vocals', 'Keys'],
    },
    { id: 1, name: 'Sam Okafor', is_you: true, is_hidden: false, photo_url: null, bio: null, parts: ['Bass', 'Vocals'] },
];

const priya: PersonCard = {
    id: 2,
    name: 'Priya Shah',
    is_you: false,
    is_guest: false,
    is_hidden: false,
    photo_url: null,
    bio: 'Soul, funk and anything with a key change.',
    parts: ['Vocals', 'Keys'],
    sets: [{ id: 9, name: 'Soul corner', jam: 'Friday jam', starts_on: '2027-01-08', role: 'runs', parts: [{ part: 'Vocals', songs: 4 }] }],
    sets_played: 23,
    tonight: null,
};

async function renderPeople() {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(peopleKeys.everyone(), people);
    await renderWithProviders(<PeopleView />, { queryClient });
}

async function renderCard(card: PersonCard) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(peopleKeys.card(card.id), card);
    await renderWithProviders(<PersonCardView personId={card.id} />, { queryClient });
}

describe('People', () => {
    it('lists everyone A–Z with what they play, and you marked', async () => {
        await renderPeople();

        const rows = within(screen.getByRole('list', { name: 'People' })).getAllByRole('link');
        expect(rows.map((row) => row.textContent)).toEqual(['LMLee Morgan', 'Priya ShahVocals, Keys', 'SOSam Okafor (you)Bass, Vocals']);
        expect(rows[1]).toHaveAttribute('href', '/people/2');
    });

    it('narrows to who plays a part, with how many on each pill', async () => {
        await renderPeople();

        const pills = within(screen.getByRole('tablist', { name: 'Plays' })).getAllByRole('tab');
        expect(pills.map((pill) => pill.textContent)).toEqual(['Everyone, 3', 'Vocals, 2', 'Bass, 1', 'Keys, 1']);

        await userEvent.click(pills[3]!);
        expect(within(screen.getByRole('list', { name: 'People' })).getAllByRole('link')).toHaveLength(1);
    });

    it('finds people by name or by their few words', async () => {
        await renderPeople();

        await userEvent.type(screen.getByRole('textbox', { name: 'Find someone' }), 'funk');
        expect(screen.getByText('Priya Shah')).toBeInTheDocument();
        expect(screen.queryByText('Lee Morgan')).not.toBeInTheDocument();

        await userEvent.clear(screen.getByRole('textbox', { name: 'Find someone' }));
        await userEvent.type(screen.getByRole('textbox', { name: 'Find someone' }), 'zzz');
        expect(screen.getByText('No one found.')).toBeInTheDocument();
    });
});

describe('PersonCardView', () => {
    it('shows what they play, their few words, sets coming up and sets so far', async () => {
        await renderCard(priya);

        expect(screen.getByRole('heading', { name: 'Priya Shah' })).toBeInTheDocument();
        expect(screen.getByText('Plays vocals, keys')).toBeInTheDocument();
        expect(screen.getByText('Soul, funk and anything with a key change.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Soul corner/ })).toHaveAttribute('href', '/sets/9');
        expect(screen.getByText(/runs the set · vocals on 4 songs/)).toBeInTheDocument();
        expect(screen.getByText('On 23 sets since joining')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /Add a photo/ })).not.toBeInTheDocument();
    });

    it('tells the host who wrote a guest in, while the jam is on (agreed 2026-12-27)', async () => {
        await renderCard({
            ...priya,
            id: 41,
            name: 'Alex Rivera',
            is_guest: true,
            bio: null,
            parts: [],
            sets: [],
            sets_played: 0,
            tonight: { jam: 'Friday jam', since: '20:15', written_in_by: 'Sam' },
        });

        expect(screen.getByText('Here at Friday jam')).toBeInTheDocument();
        expect(screen.getByText('Since 20:15 · written in by Sam')).toBeInTheDocument();
    });

    it('tells an admin when an account is hidden from lists', async () => {
        await renderCard({ ...priya, is_hidden: true });

        expect(screen.getByText('Hidden from lists · only admins see this account in them')).toBeInTheDocument();
    });

    it('leaves out what they have not filled in, rather than saying so', async () => {
        await renderCard({ ...priya, id: 3, name: 'Lee Morgan', bio: null, parts: [], sets: [], sets_played: 0 });

        expect(screen.queryByText(/play/)).not.toBeInTheDocument();
        expect(screen.getByText('Not on any sets coming up.')).toBeInTheDocument();
        expect(screen.queryByText(/since joining/)).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /Add a photo/ })).not.toBeInTheDocument();
    });

    it('turns what is missing on your own card into prompts that lead to About you', async () => {
        await renderCard({ ...priya, id: 1, name: 'Sam Okafor', is_you: true, is_hidden: false, bio: null, parts: [] });

        expect(screen.getByRole('link', { name: 'Add a photo' })).toHaveAttribute('href', '/you/about');
        expect(screen.getByRole('link', { name: 'A few words about you' })).toHaveAttribute('href', '/you/about');
        expect(screen.getByRole('link', { name: 'Say what you play' })).toHaveAttribute('href', '/you/about');
    });
});
