import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InlineChoices } from './InlineChoices';

describe('InlineChoices', () => {
    it('offers each choice, focuses the first and picks one', async () => {
        const onBass = vi.fn();
        render(
            <InlineChoices
                prompt="Take your name off"
                choices={[
                    { label: 'Bass', accessibleLabel: 'Take your name off bass on Valerie', onPick: onBass },
                    { label: 'Both', onPick: vi.fn() },
                ]}
                onClose={vi.fn()}
            />,
        );

        const bass = screen.getByRole('button', { name: 'Take your name off bass on Valerie' });
        expect(screen.getByRole('group', { name: 'Take your name off' })).toBeInTheDocument();
        expect(bass).toHaveFocus();

        await userEvent.click(bass);
        expect(onBass).toHaveBeenCalledOnce();
    });

    it('closes with Escape or the cross', async () => {
        const onClose = vi.fn();
        render(<InlineChoices prompt="Take your name off" choices={[{ label: 'Bass', onPick: vi.fn() }]} onClose={onClose} />);

        await userEvent.keyboard('{Escape}');
        await userEvent.click(screen.getByRole('button', { name: 'Close' }));

        expect(onClose).toHaveBeenCalledTimes(2);
    });
});
