import { useEffect, useRef, useState, type FormEvent } from 'react';
import { filledButton, plainButton } from '@/components/buttons';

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
    const formRef = useRef<HTMLFormElement>(null);

    // Opened from the + at the top, it may be far down the page: bring it to the middle.
    useEffect(() => {
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        formRef.current?.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    }, []);

    const save = (event?: FormEvent) => {
        event?.preventDefault();

        if (!isSaving) {
            onSave(name.trim() === '' ? null : name.trim());
        }
    };

    return (
        <form
            ref={formRef}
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
            <h2 className="text-heading">
                <input
                    aria-label="Set name"
                    autoFocus
                    value={name}
                    size={1}
                    maxLength={80}
                    placeholder={suggestedName}
                    onChange={(event) => setName(event.target.value)}
                    className="w-full border-0 border-b-2 border-you-ink bg-transparent p-0 pb-1 text-heading text-ink placeholder:text-muted focus-visible:outline-none"
                />
            </h2>
            {note ? <p className="mt-2 text-detail text-muted">{note}</p> : null}
            <div className="mt-3 flex items-center justify-end gap-4">
                <button type="button" onClick={onCancel} className={plainButton}>
                    Cancel
                </button>
                <button type="submit" disabled={isSaving} className={filledButton}>
                    {actionLabel}
                </button>
            </div>
        </form>
    );
}
