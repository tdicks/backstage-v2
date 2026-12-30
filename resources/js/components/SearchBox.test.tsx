import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { SearchBox } from './SearchBox';

function Box() {
    const [value, setValue] = useState('');

    return <SearchBox label="Find a jam" value={value} onChange={setValue} placeholder="Find a jam, set or song" />;
}

describe('SearchBox', () => {
    it('shows × once something is typed, which clears it and leaves you in the box', async () => {
        render(<Box />);
        const box = screen.getByRole('textbox', { name: 'Find a jam' });

        expect(screen.queryByRole('button', { name: 'Clear the search' })).not.toBeInTheDocument();
        await userEvent.type(box, 'blues');
        await userEvent.click(screen.getByRole('button', { name: 'Clear the search' }));

        expect(box).toHaveValue('');
        expect(box).toHaveFocus();
        expect(screen.queryByRole('button', { name: 'Clear the search' })).not.toBeInTheDocument();
    });
});
