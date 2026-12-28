import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Count, jamStatus, setStatus, StatusDot, StatusFact, Tag } from './status';

describe('jamStatus', () => {
    it.each<[string, boolean, string]>([
        ['upcoming', true, 'Sign-ups open'],
        ['upcoming', false, 'Sign-ups closed'],
        ['in_session', true, 'On now'],
        ['finished', true, 'Finished'],
    ])('says a %s jam taking names %s is "%s"', (status, isTakingNames, label) => {
        expect(jamStatus({ status, is_taking_names: isTakingNames }).label).toBe(label);
    });

    it('uses one amber for sign-ups open, wherever it shows', () => {
        expect(jamStatus({ status: 'upcoming', is_taking_names: true }).dot).toBe('bg-amber-400');
    });
});

describe('setStatus', () => {
    const jam = { status: 'upcoming', is_taking_names: true };

    it('says a planned set is planned', () => {
        expect(setStatus({ is_planned: true, is_taking_names: false }, null).label).toBe('Planned');
    });

    it('follows its jam, closed when the set has closed its own sign-ups', () => {
        expect(setStatus({ is_planned: false, is_taking_names: true }, jam).label).toBe('Sign-ups open');
        expect(setStatus({ is_planned: false, is_taking_names: false }, jam).label).toBe('Sign-ups closed');
        expect(setStatus({ is_planned: false, is_taking_names: true }, { ...jam, is_taking_names: false }).label).toBe('Sign-ups closed');
    });
});

describe('status, tags and counts', () => {
    it('shows a status as its words', () => {
        render(<StatusDot status={jamStatus({ status: 'in_session', is_taking_names: true })} />);

        expect(screen.getByText('On now')).toBeInTheDocument();
    });

    it('shows a status as a fact: body-size words, the dot in an icon-sized space', () => {
        render(<StatusFact status={jamStatus({ status: 'upcoming', is_taking_names: true })} />);

        const words = screen.getByText('Sign-ups open');
        expect(words.parentElement).toHaveClass('text-body');
        expect(words.previousElementSibling).toHaveClass('size-4');
    });

    it('shows a tag in its words, and a count with words for screen readers', () => {
        render(
            <>
                <Tag tone="problem">1 can't work</Tag>
                <Count count={2} label="2 waiting for your answer" />
            </>,
        );

        expect(screen.getByText("1 can't work")).toBeInTheDocument();
        expect(screen.getByText('2 waiting for your answer')).toBeInTheDocument();
    });
});
