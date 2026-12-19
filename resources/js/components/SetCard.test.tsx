import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SetCard } from './SetCard';
import { SetSongRow } from './SetSongRow';
import { Slot } from './Slot';

describe('SetCard', () => {
    it('shows the set, who runs it, and its songs with their slots', () => {
        render(
            <SetCard title="Early doors" organiser="Priya" isTakingNames>
                <SetSongRow title="Valerie" artist="Amy Winehouse">
                    <Slot part="Vocals" state="someone" name="Priya" />
                </SetSongRow>
            </SetCard>,
        );

        const set = screen.getByRole('article', { name: 'Early doors' });
        expect(within(set).getByText('Run by')).toBeInTheDocument();
        expect(within(set).getByText('P')).toBeInTheDocument();
        expect(within(set).getByText('Sign-ups open')).toBeInTheDocument();
        expect(within(set).getByRole('heading', { name: 'Valerie' })).toBeInTheDocument();
        expect(within(set).getByText('Amy Winehouse')).toBeInTheDocument();
        expect(within(set).getByRole('group', { name: 'Vocals, Priya' })).toBeInTheDocument();
    });

    it('says when a set is yours and sign-ups are closed', () => {
        render(
            <SetCard title="Heavy hour" organiser="You" isYours isTakingNames={false}>
                {null}
            </SetCard>,
        );

        expect(screen.getByText('You')).toBeInTheDocument();
        expect(screen.getByText('Sign-ups closed')).toBeInTheDocument();
    });
});
