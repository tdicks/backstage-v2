import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/lib/test/render';
import { fakeApi, json } from '@/features/sheet/testServer';
import type { SearchResults } from './queries';
import { recentSearches, SearchEverythingLayer } from './SearchEverything';

const song = (id: number, title: string): SearchResults['songs'][number] => ({ id, title, artist: 'Someone', is_standard: false, you_on: null });

const results: SearchResults = {
    order: ['songs', 'jams'],
    songs: [song(1, 'Valerie'), song(2, 'Black Valentine'), song(3, 'Valley Girl'), song(4, 'Valse')],
    people: [],
    sets: [],
    jams: [{ id: 9, name: "Valentine's jam", starts_on: '2027-02-14', venue: 'The Crown', status: 'upcoming' }],
};

afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
});

describe('Search everything (agreed 2026-12-26)', () => {
    it('shows three of each kind best first, and All N shows the rest of one kind', async () => {
        fakeApi(() => json(200, { data: results }));
        await renderWithProviders(<SearchEverythingLayer onClose={() => {}} />);

        await userEvent.type(screen.getByRole('searchbox'), 'val');
        const songs = await screen.findByRole('region', { name: 'Songs' });
        expect(within(songs).getAllByRole('link')).toHaveLength(3);
        expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual(['Songs', 'Jams']);

        await userEvent.click(within(songs).getByRole('button', { name: 'All 4 ›' }));
        expect(within(screen.getByRole('region', { name: 'Songs' })).getAllByRole('link')).toHaveLength(4);
        expect(screen.queryByRole('region', { name: 'Jams' })).not.toBeInTheDocument();
    });

    it('remembers what you searched for when you open a result, newest first, without repeats', async () => {
        fakeApi(() => json(200, { data: results }));
        window.localStorage.setItem('backstage.search.recent', JSON.stringify(['priya', 'VAL']));
        await renderWithProviders(<SearchEverythingLayer onClose={() => {}} />);

        expect(within(screen.getByRole('region', { name: 'Recent searches' })).getByText('priya')).toBeInTheDocument();
        await userEvent.type(screen.getByRole('searchbox'), 'val');
        await userEvent.click(await screen.findByRole('link', { name: /Valerie/ }));

        expect(recentSearches()).toEqual(['val', 'priya']);
    });
});
