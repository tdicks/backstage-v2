import { useId, useState } from 'react';
import { rowList, rowTap, RowSign, RowWords } from '@/components/Row';
import { dateTimeClass, fieldClass, labelClass, OptionRow, SavePair, SwitchRow } from '@/components/OptionRows';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { jamDate, timeSpan } from '@/lib/dates';
import { useUpdateJam, type JamChanges, type JamSheet } from './queries';
import { DisplayPicker } from './DisplayPicker';
import { useOpenRunningOrder } from './LiveView';
import { VenuePicker } from './VenuePicker';

type JamRow = 'text' | 'when' | 'venue' | 'display';

/** A start time not set yet is offered as 6pm (agreed 2026-12-24). */
export const usualStartTime = '18:00';

/**
 * A jam's details under the cog in its box, changed like a set's (agreed 2026-12-24, mock-up
 * https://claude.ai/artifact/UKBeCgWyQpRNEkRPwLrbUk): Name and description, When, Venue, each a row
 * that opens one at a time and saves with its own Save; Sign-ups as a switch; Delete jam at the foot.
 * Live display picks the screen by the stage that shows the jam (agreed 2026-12-26); only admins
 * change jams, so only they see it. Nothing opens a picker until it's tapped. Every change has Undo.
 */
/**
 * The first row under the cog, for the host and admins on any jam that hasn't finished (user
 * decision 2027-01-01, mock-up https://claude.ai/artifact/VhHqXHhfLoe8m3mDtpr7gZ): it opens the run
 * sheet, to plan the order and timings in advance. Named as the page it opens.
 */
function RunSheetRow({ sheet }: { sheet: JamSheet }) {
    const openRunSheet = useOpenRunningOrder();
    const count = (sheet.tonight ?? sheet.plan)?.sets.length ?? sheet.sets.length;

    return (
        <button type="button" onClick={() => openRunSheet(sheet.id)} className={rowTap}>
            <RowWords title="Run sheet" detail={`Running order and timings · ${count} ${count === 1 ? 'set' : 'sets'}`} isCut />
            <RowSign kind="page" />
        </button>
    );
}

export function JamOptions({ sheet, onDelete }: { sheet: JamSheet; onDelete?: () => void }) {
    const { offerUndo, tell } = useUndo();
    const updateJam = useUpdateJam(sheet.id, tell);
    const [openRow, setOpenRow] = useState<JamRow | null>(null);
    const toggleRow = (row: JamRow) => setOpenRow(openRow === row ? null : row);
    const isFinished = sheet.status === 'finished';
    const venueLabelId = useId();
    const displayLabelId = useId();

    // Saves the change and offers Undo, which puts back what those fields were.
    const save = (changes: JamChanges, message: string) => {
        const before = Object.fromEntries(
            Object.keys(changes).map((key) => {
                const field = key as keyof JamChanges;
                const was: Record<string, unknown> = {
                    name: sheet.name,
                    description: sheet.description,
                    starts_on: sheet.starts_on,
                    start_time: sheet.start_time,
                    venue_id: sheet.venue?.id ?? null,
                    display_id: sheet.display?.id ?? null,
                    is_taking_names: sheet.is_taking_names,
                };

                return [field, was[field]];
            }),
        ) as JamChanges;

        updateJam.mutate(changes);
        offerUndo({ message, onUndo: () => updateJam.mutate(before) });
    };

    return (
        <div role="group" aria-label={`${sheet.name} options`} className={cn('line-open mt-1 border-t border-dashed border-rule', rowList)}>
            {sheet.abilities.plan ? <RunSheetRow sheet={sheet} /> : null}
            {sheet.abilities.update ? (
                <>
                    <OptionRow
                        label="Name and description"
                        detail={[sheet.name, sheet.description ?? 'No description'].join(' · ')}
                        isOpen={openRow === 'text'}
                        onClick={() => toggleRow('text')}
                    >
                        <TextForm
                            sheet={sheet}
                            onCancel={() => setOpenRow(null)}
                            onSave={(changes) => {
                                setOpenRow(null);
                                save(changes, changes.name ? `Renamed the jam ${changes.name}` : 'Saved the description');
                            }}
                        />
                    </OptionRow>
                    <OptionRow
                        label="When"
                        detail={`${jamDate(sheet.starts_on)} · ${sheet.start_time ? timeSpan(sheet.start_time, sheet.end_time) : 'no start time'}`}
                        isOpen={openRow === 'when'}
                        onClick={() => toggleRow('when')}
                    >
                        <WhenForm
                            sheet={sheet}
                            onCancel={() => setOpenRow(null)}
                            onSave={(changes) => {
                                setOpenRow(null);
                                save(changes, 'Changed the jam’s time');
                            }}
                        />
                    </OptionRow>
                    <OptionRow label="Venue" detail={sheet.venue?.name ?? 'None'} isOpen={openRow === 'venue'} onClick={() => toggleRow('venue')}>
                        <span id={venueLabelId} className="sr-only">
                            Venue
                        </span>
                        <VenuePicker
                            labelId={venueLabelId}
                            venueId={sheet.venue?.id ?? null}
                            onChange={(venueId) => {
                                setOpenRow(null);
                                save({ venue_id: venueId }, venueId === null ? 'Took the venue off' : 'Changed the venue');
                            }}
                        />
                    </OptionRow>
                    <OptionRow label="Live display" detail={sheet.display?.name ?? 'None'} isOpen={openRow === 'display'} onClick={() => toggleRow('display')}>
                        <span id={displayLabelId} className="sr-only">
                            Which screen shows this jam?
                        </span>
                        <DisplayPicker
                            labelId={displayLabelId}
                            displayId={sheet.display?.id ?? null}
                            onChange={(displayId) => {
                                setOpenRow(null);
                                save({ display_id: displayId }, displayId === null ? 'No display for this jam' : 'Changed the live display');
                            }}
                        />
                    </OptionRow>
                    {isFinished ? null : (
                        <SwitchRow
                            label="Sign-ups"
                            detail={sheet.is_taking_names ? 'Open' : 'Closed'}
                            isOn={sheet.is_taking_names}
                            onToggle={() =>
                                save({ is_taking_names: !sheet.is_taking_names }, sheet.is_taking_names ? 'Closed sign-ups' : 'Sign-ups open again')
                            }
                        />
                    )}
                </>
            ) : null}
            {onDelete ? (
                <div className="flex justify-end pt-1">
                    <button
                        type="button"
                        onClick={onDelete}
                        className="min-h-11 text-detail text-muted underline decoration-muted/45 underline-offset-4 focus-visible:outline-2 focus-visible:outline-ink"
                    >
                        Delete jam
                    </button>
                </div>
            ) : null}
        </div>
    );
}

function TextForm({ sheet, onSave, onCancel }: { sheet: JamSheet; onSave: (changes: JamChanges) => void; onCancel: () => void }) {
    const [name, setName] = useState(sheet.name);
    const [description, setDescription] = useState(sheet.description ?? '');
    const changes: JamChanges = {
        ...(name.trim() !== '' && name.trim() !== sheet.name ? { name: name.trim() } : {}),
        ...(description.trim() !== (sheet.description ?? '') ? { description: description.trim() === '' ? null : description.trim() } : {}),
    };

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                onSave(changes);
            }}
        >
            <label className="block">
                <span className={labelClass}>Name</span>
                <input name="name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} className={cn(fieldClass, 'min-h-11')} />
            </label>
            <label className="block">
                <span className={labelClass}>Description</span>
                <textarea
                    name="description"
                    value={description}
                    rows={3}
                    placeholder="Anything people should know"
                    onChange={(event) => setDescription(event.target.value)}
                    className={cn(fieldClass, 'min-h-20 resize-y placeholder:text-muted/70')}
                />
            </label>
            <SavePair canSave={Object.keys(changes).length > 0} onCancel={onCancel} />
        </form>
    );
}

function WhenForm({ sheet, onSave, onCancel }: { sheet: JamSheet; onSave: (changes: JamChanges) => void; onCancel: () => void }) {
    const savedTime = sheet.start_time?.slice(0, 5) ?? null;
    const [date, setDate] = useState(sheet.starts_on);
    const savedEnd = sheet.end_time?.slice(0, 5) ?? null;
    const [time, setTime] = useState(savedTime ?? usualStartTime);
    const [end, setEnd] = useState(savedEnd ?? '');
    const changes: JamChanges = {
        ...(date !== '' && date !== sheet.starts_on ? { starts_on: date } : {}),
        ...(time !== (savedTime ?? '') ? { start_time: time === '' ? null : time } : {}),
        ...(end !== (savedEnd ?? '') ? { end_time: end === '' ? null : end } : {}),
    };

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                onSave(changes);
            }}
        >
            {/* The date is the longest, so it gets more of the row than the times (2026-12-24). */}
            <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3">
                <label className="block min-w-0">
                    <span className={labelClass}>Date</span>
                    <input
                        type="date"
                        name="starts_on"
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                        className={cn(fieldClass, dateTimeClass, 'min-h-11')}
                    />
                </label>
                <label className="block min-w-0">
                    <span className={labelClass}>Starts</span>
                    <input
                        type="time"
                        name="start_time"
                        value={time}
                        onChange={(event) => setTime(event.target.value)}
                        className={cn(fieldClass, dateTimeClass, 'min-h-11')}
                    />
                </label>
                <label className="block min-w-0">
                    <span className={labelClass}>Ends</span>
                    <input
                        type="time"
                        name="end_time"
                        value={end}
                        onChange={(event) => setEnd(event.target.value)}
                        className={cn(fieldClass, dateTimeClass, 'min-h-11')}
                    />
                </label>
            </div>
            <SavePair canSave={Object.keys(changes).length > 0} onCancel={onCancel} />
        </form>
    );
}
