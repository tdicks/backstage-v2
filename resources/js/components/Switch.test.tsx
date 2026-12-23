import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Switch } from './Switch';

describe('Switch', () => {
    it('says whether it is on, with no word on it, and toggles in one tap', async () => {
        const onToggle = vi.fn();
        const { rerender } = render(<Switch isOn={false} label="Sign-ups" onToggle={onToggle} />);
        const toggle = screen.getByRole('switch', { name: 'Sign-ups' });

        expect(toggle).not.toBeChecked();
        expect(toggle).toHaveTextContent('');

        await userEvent.click(toggle);
        expect(onToggle).toHaveBeenCalledTimes(1);

        rerender(<Switch isOn label="Sign-ups" onToggle={onToggle} />);
        expect(screen.getByRole('switch', { name: 'Sign-ups' })).toBeChecked();
    });
});
