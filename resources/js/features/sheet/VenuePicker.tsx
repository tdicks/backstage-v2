import { useQuery } from '@tanstack/react-query';
import { useId, useState, type FocusEvent } from 'react';
import { cn } from '@/lib/cn';
import { messageOf, useAddVenue, venuesQueryOptions } from './queries';

const chip =
    'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

type VenuePickerProps = {
    labelId: string;
    venueId: number | null;
    onChange: (venueId: number | null) => void;
};

/**
 * Saved venues as one-tap chips, most recently used first. "+ New venue" writes in a name and the
 * address the map uses; it's saved as you leave those two lines and picked straight away.
 */
export function VenuePicker({ labelId, venueId, onChange }: VenuePickerProps) {
    const { data: venues = [] } = useQuery(venuesQueryOptions());
    const addVenue = useAddVenue();
    const [isWriting, setIsWriting] = useState(false);
    const [name, setName] = useState('');
    const [address, setAddress] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const nameId = useId();
    const addressId = useId();

    const save = () => {
        if (name.trim() === '') {
            setIsWriting(false);

            return;
        }

        addVenue.mutate(
            { name: name.trim(), address: address.trim() === '' ? null : address.trim() },
            {
                onSuccess: (venue) => {
                    setIsWriting(false);
                    setName('');
                    setAddress('');
                    setProblem(null);
                    onChange(venue.id);
                },
                onError: (error) => setProblem(messageOf(error, "Couldn't save the venue.")),
            },
        );
    };

    const saveOnLeaving = (event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
            save();
        }
    };

    return (
        <div className="flex flex-col gap-2">
            <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-1.5">
                {venues.map((venue) => (
                    <button
                        key={venue.id}
                        type="button"
                        aria-pressed={venue.id === venueId}
                        onClick={() => onChange(venue.id === venueId ? null : venue.id)}
                        className={cn(chip, venue.id === venueId ? 'border-you-ink bg-you-soft text-you-ink' : 'border-line bg-surface text-ink')}
                    >
                        {venue.name}
                    </button>
                ))}
                {isWriting ? null : (
                    <button type="button" onClick={() => setIsWriting(true)} className={cn(chip, 'border-line bg-surface text-ink')}>
                        + New venue
                    </button>
                )}
            </div>
            {isWriting ? (
                <div
                    className="flex flex-col gap-2"
                    onBlur={saveOnLeaving}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            save();
                        } else if (event.key === 'Escape') {
                            setIsWriting(false);
                        }
                    }}
                >
                    <label htmlFor={nameId} className="text-xs font-semibold text-muted">
                        New venue
                    </label>
                    <input id={nameId} autoFocus value={name} onChange={(event) => setName(event.target.value)} className={lineInput} />
                    <label htmlFor={addressId} className="text-xs font-semibold text-muted">
                        Address, for the map
                    </label>
                    <input id={addressId} value={address} onChange={(event) => setAddress(event.target.value)} className={lineInput} />
                </div>
            ) : null}
            {problem ? <p className="text-sm text-problem">{problem}</p> : null}
        </div>
    );
}

/** A ruled line to write on, like the rest of the sheet. */
export const lineInput =
    'min-h-11 w-full border-0 border-b-[1.5px] border-line bg-transparent px-0.5 text-base text-ink focus-visible:border-you-ink focus-visible:outline-none';
