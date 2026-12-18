import { useEffect, useId, useRef, useState } from 'react';

export type ConfirmationProps = {
    open: boolean;
    /** The question, naming the thing: "Delete the Thursday jam?" */
    title: string;
    /** What will be lost, in the person's terms. */
    lose: string[];
    /** What stays, so people aren't afraid of losing more than they will. */
    keep?: string;
    /** The red button repeats the action: "Delete jam". */
    confirmLabel: string;
    /**
     * When a lot could be lost, the person types this (a jam's name, or "delete") before the red
     * button works. Matching ignores case and surrounding spaces.
     */
    typeToConfirm?: string;
    onConfirm: () => void;
    /** Called for "Keep it", Escape, or anything else that closes it without confirming. */
    onKeep: () => void;
};

/**
 * The only pop-up in the app, for actions that can't be undone. Everyday removals happen
 * straight away and offer Undo instead. "Keep it" has focus, so Enter is safe.
 */
export function Confirmation({ open, title, lose, keep, confirmLabel, typeToConfirm, onConfirm, onKeep }: ConfirmationProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const keepRef = useRef<HTMLButtonElement>(null);
    const confirmedRef = useRef(false);
    const [typed, setTyped] = useState('');
    const titleId = useId();
    const inputId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;

        if (!dialog) {
            return;
        }

        if (open && !dialog.open) {
            confirmedRef.current = false;
            setTyped('');
            dialog.showModal();
            keepRef.current?.focus();
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    const canConfirm = typeToConfirm === undefined || typed.trim().toLowerCase() === typeToConfirm.trim().toLowerCase();

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            onClose={() => {
                if (!confirmedRef.current) {
                    onKeep();
                }
            }}
            className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/55"
        >
            <form
                method="dialog"
                className="flex flex-col gap-3 p-5"
                onSubmit={(event) => {
                    event.preventDefault();
                }}
            >
                <h2 id={titleId} className="font-display text-xl font-bold">
                    {title}
                </h2>
                <div className="text-[0.95rem]">
                    <p>This can't be undone. You'll lose:</p>
                    <ul className="mt-1 list-disc pl-5">
                        {lose.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                </div>
                {keep ? <p className="text-sm text-muted">{keep}</p> : null}
                {typeToConfirm !== undefined ? (
                    <label htmlFor={inputId} className="text-sm">
                        Type <strong>{typeToConfirm}</strong> to confirm
                        <input
                            id={inputId}
                            value={typed}
                            onChange={(event) => setTyped(event.target.value)}
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            className="mt-1.5 block min-h-11 w-full rounded-lg border border-line bg-page px-3 text-base text-ink"
                        />
                    </label>
                ) : null}
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                    <button
                        ref={keepRef}
                        type="button"
                        onClick={() => dialogRef.current?.close()}
                        className="min-h-11 rounded-lg border border-line bg-surface px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        Keep it
                    </button>
                    <button
                        type="button"
                        disabled={!canConfirm}
                        onClick={() => {
                            confirmedRef.current = true;
                            dialogRef.current?.close();
                            onConfirm();
                        }}
                        className="min-h-11 rounded-lg bg-problem px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45"
                    >
                        {confirmLabel}
                    </button>
                </div>
            </form>
        </dialog>
    );
}
