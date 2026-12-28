import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SetCard } from './SetCard';
import { SetSongRow } from './SetSongRow';
import { Slot } from './Slot';

describe('SetCard', () => {
    it('shows the set, who runs the set, and its songs with their slots, with no badge while sign-ups are open', () => {
        render(
            <SetCard title="Early doors" organiser="Priya" isTakingNames>
                <SetSongRow title="Valerie" artist="Amy Winehouse">
                    <Slot part="Vocals" state="someone" name="Priya" />
                </SetSongRow>
            </SetCard>,
        );

        const set = screen.getByRole('article', { name: 'Early doors' });
        expect(within(set).getByText((_, element) => element?.tagName === 'B' && element.textContent === 'Priya').parentElement).toHaveTextContent(
            'Priya’s set',
        );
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

        expect(screen.getByText('Your set')).toBeInTheDocument();
        expect(screen.getByText('Sign-ups closed')).toBeInTheDocument();
    });

    it('marks a featured set with a gold edge and "Featured" above its name', () => {
        render(
            <SetCard title="Soul corner" organiser="Priya" isFeatured isTakingNames>
                {null}
            </SetCard>,
        );

        expect(screen.getByRole('article', { name: 'Soul corner' })).toHaveClass('ring-feature');
        expect(screen.getByText('Featured')).toBeInTheDocument();
    });

    it('names you first among the collaborators, and folds the rest after three into "N more"', async () => {
        const collaborators = ['Jo', 'Sam', 'Alex', 'Kerry', 'Dee'].map((name, id) => ({ id, name }));
        render(
            <SetCard title="Soul corner" organiser="Priya" collaborators={[...collaborators, { id: 9, name: 'Tom', isYou: true }]} isTakingNames>
                {null}
            </SetCard>,
        );

        const who = screen.getByText('Priya').parentElement;
        expect(who).toHaveTextContent('Priya’s set, with you, Jo, Sam and 3 more');
        await userEvent.click(screen.getByRole('button', { name: '3 more' }));
        expect(who).toHaveTextContent('Priya’s set, with you, Jo, Sam, Alex, Kerry and Dee');
    });

    it('folds to its name, who runs the set and the facts, and the name opens it', async () => {
        const toggle = vi.fn();
        const { rerender } = render(
            <SetCard
                title="Heavy hour"
                organiser="Priya"
                isTakingNames
                freeParts={{ free: 2, total: 8 }}
                isOpen={false}
                onToggle={toggle}
                yourSongCount={1}
                openLink={<a href="/sets/1">View set ›</a>}
            >
                <li>Basket Case</li>
                <li>Holiday</li>
            </SetCard>,
        );

        const name = screen.getByRole('button', { name: 'Heavy hour' });
        expect(name).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByText('2 songs')).toBeInTheDocument();
        expect(screen.getByText('You’re on 1 song')).toBeInTheDocument();
        expect(screen.queryByText('Basket Case')).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'View set ›' })).not.toBeInTheDocument();
        await userEvent.click(name);
        expect(toggle).toHaveBeenCalledOnce();

        rerender(
            <SetCard
                title="Heavy hour"
                organiser="Priya"
                isTakingNames
                freeParts={{ free: 2, total: 8 }}
                isOpen
                onToggle={toggle}
                yourSongCount={2}
                openLink={<a href="/sets/1">View set ›</a>}
            >
                <li>Basket Case</li>
                <li>Holiday</li>
            </SetCard>,
        );
        expect(screen.getByRole('button', { name: 'Heavy hour' })).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Basket Case')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'View set ›' })).toBeInTheDocument();
        expect(screen.getByText('You’re on all 2')).toBeInTheDocument();
    });

    it('says how many parts are open, amber however many, green once full', () => {
        const { rerender } = render(
            <SetCard title="Heavy hour" organiser="Priya" isTakingNames freeParts={{ free: 5, total: 8 }}>
                {null}
            </SetCard>,
        );

        expect(screen.getByText('5 open parts').parentElement).toHaveClass('text-action-ink');
        expect(screen.getByText('5 of 8 parts free')).toBeInTheDocument();

        rerender(
            <SetCard title="Heavy hour" organiser="Priya" isTakingNames freeParts={{ free: 1, total: 8 }}>
                {null}
            </SetCard>,
        );
        expect(screen.getByText('1 open part').parentElement).toHaveClass('text-action-ink');

        rerender(
            <SetCard title="Heavy hour" organiser="Priya" isTakingNames freeParts={{ free: 0, total: 8 }}>
                {null}
            </SetCard>,
        );
        expect(screen.getByText('Full')).toBeInTheDocument();
        expect(screen.getByText('Full').parentElement).toHaveClass('text-others-ink');
    });

    it("doesn't repeat that sign-ups are closed when the whole jam is closed", () => {
        render(
            <SetCard title="Heavy hour" organiser="Priya" isTakingNames={false} isJamTakingNames={false}>
                {null}
            </SetCard>,
        );

        expect(screen.queryByText('Sign-ups closed')).not.toBeInTheDocument();
    });
});
