import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SetCard } from './SetCard';
import { SetSongRow } from './SetSongRow';
import { Slot } from './Slot';

describe('SetCard', () => {
    it('shows the set, who runs it, and its songs with their slots, with no badge while sign-ups are open', () => {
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
        expect(within(set).queryByText('Sign-ups open')).not.toBeInTheDocument();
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
        expect(screen.getByText('Closed')).toBeInTheDocument();
    });

    it('shows how many parts are free beside the name, coloured by how many are left', () => {
        const { rerender } = render(
            <SetCard title="Heavy hour" organiser="Priya" isTakingNames freeParts={{ free: 5, total: 8 }}>
                {null}
            </SetCard>,
        );

        expect(screen.getByText('5 free').parentElement).toHaveClass('text-problem-ink');
        expect(screen.getByText('5 of 8 parts free')).toBeInTheDocument();

        rerender(
            <SetCard title="Heavy hour" organiser="Priya" isTakingNames freeParts={{ free: 1, total: 8 }}>
                {null}
            </SetCard>,
        );
        expect(screen.getByText('1 free').parentElement).toHaveClass('text-others-ink');

        rerender(
            <SetCard title="Heavy hour" organiser="Priya" isTakingNames freeParts={{ free: 0, total: 8 }}>
                {null}
            </SetCard>,
        );
        expect(screen.getByText('Full')).toBeInTheDocument();
    });

    it("doesn't repeat that sign-ups are closed when the whole jam is closed", () => {
        render(
            <SetCard title="Heavy hour" organiser="Priya" isTakingNames={false} isJamTakingNames={false}>
                {null}
            </SetCard>,
        );

        expect(screen.queryByText('Closed')).not.toBeInTheDocument();
    });
});
