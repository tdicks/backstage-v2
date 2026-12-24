import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { weekday } from '@/lib/dates';
import { jamQueryOptions, messageOf, useAddJam, useDeleteJam, useUpdateJam, type JamChanges, type JamSheet } from './queries';
import { lineInput, VenuePicker } from './VenuePicker';
import { dateTimeClass } from '@/components/OptionRows';
import { usualStartTime } from './JamOptions';
import { filledButton, plainButton } from '@/components/buttons';

export type JamField = 'name' | 'starts_on' | 'start_time' | 'end_time' | 'venue' | 'description';

type Draft = { name: string; start_time: string; end_time: string; venue_id: number | null; description: string };

// A new jam starts at 6pm unless changed (agreed 2026-12-24).
/** Four hours after a start time, "20:00" → "00:00": a new jam's end until someone changes it (agreed 2026-12-24). */
function fourHoursAfter(time: string): string {
    const [hours = 0, minutes = 0] = time.split(':').map(Number);

    return `${String((hours + 4) % 24).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

const emptyDraft: Draft = { name: '', start_time: usualStartTime, end_time: fourHoursAfter(usualStartTime), venue_id: null, description: '' };

function Line({ label, htmlFor, id, className, children }: { label: string; htmlFor?: string; id?: string; className?: string; children: ReactNode }) {
    return (
        <div className={cn('flex min-w-0 flex-col gap-1', className)}>
            <label id={id} htmlFor={htmlFor} className="text-detail font-semibold text-muted">
                {label}
            </label>
            {children}
        </div>
    );
}

/** A text line that saves when you leave it, if it changed. */
function TextLine({
    id,
    value,
    placeholder,
    multiline = false,
    autoFocus = false,
    className,
    onSave,
}: {
    id: string;
    value: string;
    placeholder?: string;
    multiline?: boolean;
    autoFocus?: boolean;
    className?: string;
    onSave: (value: string) => void;
}) {
    const [text, setText] = useState(value);

    useEffect(() => setText(value), [value]);

    const props = {
        id,
        value: text,
        placeholder,
        autoFocus,
        onChange: (event: { target: { value: string } }) => setText(event.target.value),
        onBlur: () => {
            if (text.trim() !== value.trim()) {
                onSave(text.trim());
            }
        },
        className: cn(lineInput, className),
    };

    return multiline ? <textarea rows={2} {...props} className={cn(props.className, 'py-2')} /> : <input {...props} />;
}

type JamDetailsFormProps = {
    /** The jam being written on, or null for a new one that isn't saved yet. */
    jamId: number | null;
    /** The line to start on. None by default, so no picker opens by itself (agreed 2026-12-24). */
    focus?: JamField;
    onCreated?: (sheet: JamSheet) => void;
    onDone: () => void;
};

/**
 * Writing a jam's details in place (admins): name, date, start time, venue and what it's about.
 * A new jam is saved once it has a date, with Undo; after that every line saves as you leave it.
 */
export function JamDetailsForm({ jamId, focus, onCreated, onDone }: JamDetailsFormProps) {
    const { offerUndo, tell } = useUndo();
    const { data: sheet } = useQuery({ ...jamQueryOptions(jamId ?? 0), enabled: jamId !== null });
    const addJam = useAddJam();
    const deleteJam = useDeleteJam();
    const updateJam = useUpdateJam(jamId ?? 0, tell);
    const [draft, setDraft] = useState<Draft>(emptyDraft);
    const [draftDate, setDraftDate] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const ids = { name: useId(), date: useId(), time: useId(), end: useId(), venue: useId(), about: useId() };
    const venueRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (focus === 'venue') {
            venueRef.current?.querySelector('button')?.focus();
        }
    }, [focus]);

    const isNew = jamId === null;
    const values = sheet
        ? {
              name: sheet.name,
              starts_on: sheet.starts_on,
              start_time: sheet.start_time ?? '',
              end_time: sheet.end_time ?? '',
              venue_id: sheet.venue?.id ?? null,
              description: sheet.description ?? '',
          }
        : { ...draft, starts_on: draftDate };

    const create = (startsOn: string) => {
        setProblem(null);
        addJam.mutate(
            {
                starts_on: startsOn,
                name: draft.name || null,
                start_time: draft.start_time || null,
                end_time: draft.end_time || null,
                venue_id: draft.venue_id,
                description: draft.description || null,
            },
            {
                onSuccess: (created) => {
                    onCreated?.(created);
                    offerUndo({
                        message: `Added ${created.name}`,
                        onUndo: () => deleteJam.mutate({ jamId: created.id, name: created.name }, { onSuccess: onDone }),
                    });
                },
                onError: (error) => setProblem(messageOf(error, "Couldn't add the jam.")),
            },
        );
    };

    const change = (changes: JamChanges) => {
        if (isNew) {
            setDraft((current) => ({
                name: changes.name ?? current.name,
                start_time: changes.start_time === undefined ? current.start_time : (changes.start_time ?? ''),
                // An end nobody has touched follows the start, four hours on.
                end_time:
                    changes.end_time !== undefined
                        ? (changes.end_time ?? '')
                        : changes.start_time && current.end_time === fourHoursAfter(current.start_time)
                          ? fourHoursAfter(changes.start_time)
                          : current.end_time,
                venue_id: changes.venue_id === undefined ? current.venue_id : changes.venue_id,
                description: changes.description === undefined ? current.description : (changes.description ?? ''),
            }));
        } else {
            updateJam.mutate(changes);
        }
    };

    const saving = addJam.isPending || updateJam.isPending;
    const saved = !saving && (addJam.isSuccess || updateJam.isSuccess);

    return (
        <div className="flex flex-col gap-4">
            <Line label="Name" htmlFor={ids.name}>
                <TextLine
                    id={ids.name}
                    value={values.name}
                    autoFocus={focus === 'name'}
                    placeholder={values.starts_on ? `${weekday(values.starts_on)} jam` : 'Named after the day'}
                    className="text-heading"
                    onSave={(name) => {
                        if (isNew) {
                            setDraft((current) => ({ ...current, name }));
                        } else if (name !== '') {
                            change({ name });
                        }
                    }}
                />
            </Line>
            <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3">
                <Line label="Date" htmlFor={ids.date}>
                    <input
                        id={ids.date}
                        type="date"
                        value={values.starts_on}
                        autoFocus={focus === 'starts_on'}
                        onChange={(event) => {
                            const date = event.target.value;

                            if (date === '') {
                                return;
                            }

                            if (isNew) {
                                setDraftDate(date);
                            } else {
                                change({ starts_on: date });
                            }
                        }}
                        className={cn(lineInput, dateTimeClass)}
                    />
                </Line>
                <Line label="Starts" htmlFor={ids.time}>
                    <input
                        id={ids.time}
                        type="time"
                        value={values.start_time}
                        autoFocus={focus === 'start_time'}
                        onChange={(event) => change({ start_time: event.target.value === '' ? null : event.target.value })}
                        className={cn(lineInput, dateTimeClass)}
                    />
                </Line>
                <Line label="Ends" htmlFor={ids.end}>
                    <input
                        id={ids.end}
                        type="time"
                        value={values.end_time}
                        autoFocus={focus === 'end_time'}
                        onChange={(event) => change({ end_time: event.target.value === '' ? null : event.target.value })}
                        className={cn(lineInput, dateTimeClass)}
                    />
                </Line>
            </div>
            <div ref={venueRef}>
                <Line label="Venue" id={ids.venue}>
                    <VenuePicker labelId={ids.venue} venueId={values.venue_id} onChange={(venueId) => change({ venue_id: venueId })} />
                </Line>
            </div>
            <Line label="About this jam (optional)" htmlFor={ids.about}>
                <TextLine
                    id={ids.about}
                    multiline
                    value={values.description}
                    autoFocus={focus === 'description'}
                    placeholder="Anything people should know"
                    onSave={(description) => change({ description: description === '' ? null : description })}
                />
            </Line>
            {problem ? <p className="text-body text-problem">{problem}</p> : null}
            {isNew ? (
                // Nothing is saved, and nobody hears, until Add jam (agreed 2026-12-21).
                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-end gap-4">
                        <button type="button" onClick={onDone} className={plainButton}>
                            Cancel
                        </button>
                        <button type="button" disabled={draftDate === '' || addJam.isPending} onClick={() => create(draftDate)} className={filledButton}>
                            {addJam.isPending ? 'Adding…' : 'Add jam'}
                        </button>
                    </div>
                    <p className="text-right text-detail text-muted">Members hear about this jam once added.</p>
                </div>
            ) : (
                <div className="flex items-center gap-3">
                    <span aria-live="polite" className="text-detail font-semibold text-others-ink">
                        {saving ? 'Saving…' : saved ? 'Saved' : ''}
                    </span>
                    <button
                        type="button"
                        onClick={onDone}
                        className="ml-auto min-h-11 px-3 text-body font-semibold text-muted focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        Done
                    </button>
                </div>
            )}
        </div>
    );
}
