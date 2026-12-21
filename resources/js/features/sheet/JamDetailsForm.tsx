import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { weekday } from '@/lib/dates';
import { jamQueryOptions, messageOf, useAddJam, useDeleteJam, useUpdateJam, type JamChanges, type JamSheet } from './queries';
import { lineInput, VenuePicker } from './VenuePicker';

export type JamField = 'name' | 'starts_on' | 'start_time' | 'venue' | 'description';

type Draft = { name: string; start_time: string; venue_id: number | null; description: string };

const emptyDraft: Draft = { name: '', start_time: '', venue_id: null, description: '' };

function Line({ label, htmlFor, id, children }: { label: string; htmlFor?: string; id?: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-1">
            <label id={id} htmlFor={htmlFor} className="text-xs font-semibold text-muted">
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
    /** The line to start on. */
    focus?: JamField;
    onCreated?: (sheet: JamSheet) => void;
    onDone: () => void;
};

/**
 * Writing a jam's details in place (admins): name, date, start time, venue and what it's about.
 * A new jam is saved once it has a date, with Undo; after that every line saves as you leave it.
 */
export function JamDetailsForm({ jamId, focus = 'starts_on', onCreated, onDone }: JamDetailsFormProps) {
    const { offerUndo, tell } = useUndo();
    const { data: sheet } = useQuery({ ...jamQueryOptions(jamId ?? 0), enabled: jamId !== null });
    const addJam = useAddJam();
    const deleteJam = useDeleteJam();
    const updateJam = useUpdateJam(jamId ?? 0, tell);
    const [draft, setDraft] = useState<Draft>(emptyDraft);
    const [draftDate, setDraftDate] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const ids = { name: useId(), date: useId(), time: useId(), venue: useId(), about: useId() };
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
                    className="font-display text-xl font-bold"
                    onSave={(name) => {
                        if (isNew) {
                            setDraft((current) => ({ ...current, name }));
                        } else if (name !== '') {
                            change({ name });
                        }
                    }}
                />
            </Line>
            <div className="grid grid-cols-2 gap-3">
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
                        className={lineInput}
                    />
                </Line>
                <Line label="Starts" htmlFor={ids.time}>
                    <input
                        id={ids.time}
                        type="time"
                        value={values.start_time}
                        autoFocus={focus === 'start_time'}
                        onChange={(event) => change({ start_time: event.target.value === '' ? null : event.target.value })}
                        className={lineInput}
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
            {problem ? <p className="text-sm text-problem">{problem}</p> : null}
            {isNew ? (
                // Nothing is saved, and nobody hears, until Add jam (agreed 2026-12-21).
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={onDone}
                            className="min-h-11 px-1 text-sm font-semibold text-muted focus-visible:outline-2 focus-visible:outline-ink"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={draftDate === '' || addJam.isPending}
                            onClick={() => create(draftDate)}
                            className="min-h-11 rounded-[4px] bg-ink px-5 font-semibold text-surface disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                            {addJam.isPending ? 'Adding…' : 'Add jam'}
                        </button>
                    </div>
                    <p className="text-xs text-muted">Members hear about this jam once added.</p>
                </div>
            ) : (
                <div className="flex items-center gap-3">
                    <span aria-live="polite" className="text-xs font-semibold text-others-ink">
                        {saving ? 'Saving…' : saved ? 'Saved' : ''}
                    </span>
                    <button
                        type="button"
                        onClick={onDone}
                        className="ml-auto min-h-11 px-3 text-sm font-semibold text-muted focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        Done
                    </button>
                </div>
            )}
        </div>
    );
}
