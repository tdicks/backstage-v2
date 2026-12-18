import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type Status, StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
    it.each<[Status, string]>([
        ['taking-names', 'Taking names'],
        ['not-taking-names', 'Not taking names'],
        ['played', 'Played'],
        ['on-now', 'On now'],
        ['up-next', 'Up next'],
        ['session-closed', 'Session closed'],
    ])('says %s in words', (status, text) => {
        render(<StatusBadge status={status} />);

        expect(screen.getByText(text)).toBeInTheDocument();
    });

    it('takes specific words for counts', () => {
        render(
            <>
                <StatusBadge status="needs-you" label="2 gaps for you" />
                <StatusBadge status="problem" label="1 can't work" />
            </>,
        );

        expect(screen.getByText('2 gaps for you')).toBeInTheDocument();
        expect(screen.getByText("1 can't work")).toBeInTheDocument();
    });
});
