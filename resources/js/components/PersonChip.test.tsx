import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { initialsOf, PersonChip } from './PersonChip';

describe('PersonChip', () => {
    it('shows a photo in place of initials, and yours in a blue ring, still saying "You" (agreed 2026-12-26)', () => {
        const { container } = render(
            <>
                <PersonChip kind="someone" name="Priya Shah" photoUrl="/api/v1/people/2/photo?v=a" />
                <PersonChip kind="you" name="Tom Dicks" photoUrl="/api/v1/people/1/photo?v=b" />
                <PersonChip kind="guest" name="Big Steve" photoUrl="/ignored.webp" />
            </>,
        );

        const photos = [...container.querySelectorAll('img')];
        expect(photos.map((photo) => photo.getAttribute('src'))).toEqual(['/api/v1/people/2/photo?v=a', '/api/v1/people/1/photo?v=b']);
        expect(screen.queryByText('PS')).not.toBeInTheDocument();
        expect(screen.getByText('You')).toBeInTheDocument();
        expect(photos[1]?.parentElement).toHaveClass('ring-you');
        expect(screen.getByText('BS')).toBeInTheDocument();
    });

    it('shows you as "You" with an icon, not your initials', () => {
        const { container } = render(<PersonChip kind="you" name="Tom Dicks" />);

        expect(screen.getByText('You')).toBeInTheDocument();
        expect(screen.queryByText('TD')).not.toBeInTheDocument();
        expect(container.querySelector('svg')).not.toBeNull();
    });

    it('shows other people by initials and name, and marks guests', () => {
        render(
            <>
                <PersonChip kind="someone" name="Priya Shah" />
                <PersonChip kind="guest" name="Big Steve" />
            </>,
        );

        expect(screen.getByText('PS')).toBeInTheDocument();
        expect(screen.getByText('Priya Shah')).toBeInTheDocument();
        expect(screen.getByText('Big Steve')).toBeInTheDocument();
        expect(screen.getByText('guest')).toBeInTheDocument();
    });

    it('anonymises people who left', () => {
        render(<PersonChip kind="former" name="Old Name" />);

        expect(screen.getByText('Former member')).toBeInTheDocument();
        expect(screen.queryByText('Old Name')).not.toBeInTheDocument();
    });

    it('says whether someone is coming in words', () => {
        render(
            <>
                <PersonChip kind="someone" name="Priya" attendance="checked-in" />
                <PersonChip kind="someone" name="Lee" attendance="not-coming" />
            </>,
        );

        expect(screen.getByText('Checked in')).toBeInTheDocument();
        expect(screen.getByText('Not going')).toBeInTheDocument();
    });

    it('takes up to two initials', () => {
        expect(initialsOf('  priya  ann shah ')).toBe('PA');
        expect(initialsOf('Marco')).toBe('M');
    });
});
