import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Slot, slotText, type SlotState } from './Slot';

describe('Slot', () => {
    it.each<[SlotState, string | undefined, string]>([
        ['free', undefined, 'Free'],
        ['you', undefined, 'You'],
        ['someone', 'Priya', 'Priya'],
        ['not-taking-names', undefined, 'Not taking names'],
        ['cant-work', 'Lee', 'Lee'],
        ['asked', 'Jo', 'Asked Jo'],
        ['asked-you', 'Priya', 'Priya asked you'],
    ])('says what a %s slot means in words', (state, name, text) => {
        expect(slotText({ state, name })).toBe(text);
        render(<Slot part="Guitar" state={state} name={name} />);
        expect(screen.getByText(text)).toBeInTheDocument();
    });

    it('is read-only without an action', () => {
        render(<Slot part="Drums" state="someone" name="Marco" />);

        expect(screen.queryByRole('button')).not.toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Drums, Marco' })).toBeInTheDocument();
    });

    it('is a button named by its action when it can be tapped', async () => {
        const onPress = vi.fn();
        render(<Slot part="Guitar" state="free" actionLabel="Sign up for guitar on Valerie" onPress={onPress} />);

        await userEvent.click(screen.getByRole('button', { name: 'Sign up for guitar on Valerie' }));

        expect(onPress).toHaveBeenCalledOnce();
    });

    it('says why a free slot stands out', () => {
        render(<Slot part="Bass" state="free" highlight="your-part" />);
        expect(screen.getByRole('group', { name: 'Bass, Free, one of your parts' })).toBeInTheDocument();
    });

    it('adds the reason to the action of a highlighted slot', () => {
        render(<Slot part="Vocals" state="free" highlight="your-set" actionLabel="Sign up for vocals on Paranoid" onPress={vi.fn()} />);
        expect(screen.getByRole('button', { name: 'Sign up for vocals on Paranoid, a gap in your set' })).toBeInTheDocument();
    });

    it('only highlights free slots', () => {
        render(<Slot part="Bass" state="someone" name="Dan" highlight="your-part" />);
        expect(screen.getByRole('group', { name: 'Bass, Dan' })).toBeInTheDocument();
    });

    it('lets you answer when you have been asked', async () => {
        const onAnswer = vi.fn();
        render(<Slot part="Bass" state="asked-you" name="Priya" onAnswer={onAnswer} />);

        expect(screen.getByRole('group', { name: 'Bass, Priya asked you' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: "I'm in" }));
        await userEvent.click(screen.getByRole('button', { name: 'Not this time' }));

        expect(onAnswer.mock.calls).toEqual([['in'], ['not-this-time']]);
    });

    it('shows why a slot cannot work', () => {
        render(<Slot part="Drums" state="cant-work" name="Lee" problem="Not coming" />);

        expect(screen.getByRole('group', { name: 'Drums, Lee, Not coming' })).toBeInTheDocument();
    });

    it('marks slots that are new since you last looked', () => {
        render(<Slot part="Drums" state="someone" name="Marco" isNew />);

        expect(screen.getByRole('group', { name: 'Drums, Marco (new)' })).toBeInTheDocument();
    });
});
