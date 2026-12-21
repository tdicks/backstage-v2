import { useState, type FormEvent } from 'react';

type NewSetCardProps = {
    /** What it's called if nothing is written: "Sam's set". */
    suggestedName: string;
    /** "Start set" on a sheet, "Plan set" on Sets. */
    actionLabel: string;
    /** Who sees it once it's saved. */
    note?: string;
    isSaving: boolean;
    /** Saves it, with the name written or null for the suggested one. */
    onSave: (name: string | null) => void;
    onCancel: () => void;
};

/**
 * A blank set waiting to be started or planned (agreed 2026-12-21, mock-up
 * https://claude.ai/artifact/VHtGR2o3RzzvK8jkZZtspm). Nothing is saved, and nobody sees it, until
 * Start set (or Enter). Cancel, Escape, or tapping away with nothing written drops it.
 */
export function NewSetCard({ suggestedName, actionLabel, note, isSaving, onSave, onCancel }: NewSetCardProps) {
    const [name, setName] = useState('');

    const save = (event?: FormEvent) => {
        event?.preventDefault();

        if (!isSaving) {
            onSave(name.trim() === '' ? null : name.trim());
        }
    };

    return (
        <form
            aria-label="New set"
            onSubmit={save}
            onBlur={(event) => {
                if (name.trim() === '' && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    onCancel();
                }
            }}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    onCancel();
                }
            }}
            className="paper rounded-[4px] px-4 py-3 outline-[1.5px] -outline-offset-[1.5px] outline-action-quiet outline-dashed"
        >
            <h2 className="font-display text-lg leading-tight font-bold">
                <input
                    aria-label="Set name"
                    autoFocus
                    value={name}
                    size={1}
                    maxLength={80}
                    placeholder={suggestedName}
                    onChange={(event) => setName(event.target.value)}
                    className="w-full border-0 border-b-2 border-you-ink bg-transparent p-0 pb-0.5 font-display text-lg font-bold text-ink placeholder:text-muted focus-visible:outline-none"
                />
            </h2>
            {note ? <p className="mt-2 text-[13px] text-muted">{note}</p> : null}
            <div className="mt-3 flex items-center justify-between gap-3">
                <button
                    type="button"
                    onClick={onCancel}
                    className="min-h-11 px-1 text-sm font-semibold text-muted focus-visible:outline-2 focus-visible:outline-ink"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    disabled={isSaving}
                    className="min-h-11 rounded-[4px] bg-ink px-5 font-semibold text-surface disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                    {actionLabel}
                </button>
            </div>
        </form>
    );
}
