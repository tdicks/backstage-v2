import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Confirmation, type ConfirmationProps } from './Confirmation';

function Harness(props: Partial<ConfirmationProps>) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>
                Delete jam
            </button>
            <Confirmation
                open={open}
                title="Delete the Thursday jam?"
                lose={['4 sets and 23 names on the sheet']}
                keep="Songs stay in the songbook."
                confirmLabel="Delete jam"
                onConfirm={() => {
                    setOpen(false);
                    props.onConfirm?.();
                }}
                onKeep={() => {
                    setOpen(false);
                    props.onKeep?.();
                }}
                {...(props.typeToConfirm ? { typeToConfirm: props.typeToConfirm } : {})}
            />
        </>
    );
}

async function openIt() {
    await userEvent.click(screen.getByRole('button', { name: 'Delete jam' }));
}

describe('Confirmation', () => {
    it('says what will be lost and what stays, with Keep it as the safe default', async () => {
        render(<Harness />);
        await openIt();

        const dialog = screen.getByRole('dialog', { name: 'Delete the Thursday jam?' });
        expect(dialog).toHaveTextContent("This can't be undone");
        expect(dialog).toHaveTextContent('4 sets and 23 names on the sheet');
        expect(dialog).toHaveTextContent('Songs stay in the songbook.');
        expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus();
    });

    it('does nothing when you keep it', async () => {
        const onConfirm = vi.fn();
        const onKeep = vi.fn();
        render(<Harness onConfirm={onConfirm} onKeep={onKeep} />);
        await openIt();

        await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));

        expect(onKeep).toHaveBeenCalledOnce();
        expect(onConfirm).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('goes ahead when you confirm', async () => {
        const onConfirm = vi.fn();
        const onKeep = vi.fn();
        render(<Harness onConfirm={onConfirm} onKeep={onKeep} />);
        await openIt();

        await userEvent.click(screen.getAllByRole('button', { name: 'Delete jam' })[1]!);

        expect(onConfirm).toHaveBeenCalledOnce();
        expect(onKeep).not.toHaveBeenCalled();
    });

    it('needs the name typed when a lot could be lost', async () => {
        const onConfirm = vi.fn();
        render(<Harness onConfirm={onConfirm} typeToConfirm="Thursday jam" />);
        await openIt();

        const confirm = screen.getAllByRole('button', { name: 'Delete jam' })[1]!;
        expect(confirm).toBeDisabled();

        await userEvent.type(screen.getByLabelText(/Type Thursday jam to confirm/), '  thursday JAM ');
        expect(confirm).toBeEnabled();

        await userEvent.click(confirm);
        expect(onConfirm).toHaveBeenCalledOnce();
    });
});
