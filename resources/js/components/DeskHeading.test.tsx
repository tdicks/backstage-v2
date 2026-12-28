import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DeskHeading } from './DeskHeading';

describe('DeskHeading (agreed 2026-12-28)', () => {
    it('is a section straight under the page title, bigger than the card names under it', () => {
        render(<DeskHeading>Next jam</DeskHeading>);

        expect(screen.getByRole('heading', { level: 2, name: 'Next jam' })).toHaveClass('text-section', 'text-desk-ink');
    });

    it('stays small and muted for a group inside a section', () => {
        render(<DeskHeading level={3}>January</DeskHeading>);

        expect(screen.getByRole('heading', { level: 3, name: 'January' })).toHaveClass('text-body', 'font-bold', 'text-desk-muted');
        // Its own height, close to what it labels: not the 44px row of a section.
        expect(screen.getByRole('heading', { level: 3 }).closest('div')).not.toHaveClass('min-h-11');
    });

    it('puts a detail such as a date on a plain line under the heading, not in it', () => {
        render(<DeskHeading detail="Sun 31 Jan 2027">Shred the blues</DeskHeading>);

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^Shred the blues$/);
        expect(screen.getByText('Sun 31 Jan 2027')).toHaveClass('text-detail', 'text-desk-muted');
    });
});
