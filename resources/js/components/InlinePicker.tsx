import { CheckIcon } from "@heroicons/react/20/solid";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export type InlinePickerOption = {
    id: string;
    /** What the toggle says, e.g. "Bass". */
    label: string;
};

export type InlinePickerProps = {
    /** What picking does, e.g. "Take your name off". */
    prompt: string;
    options: InlinePickerOption[];
    /** The confirm button's words for what's picked, e.g. "Take off bass and keys". */
    confirmLabel: (picked: InlinePickerOption[]) => string;
    /** The confirm button's words before anything is picked, e.g. "Pick a part". */
    emptyLabel: string;
    onConfirm: (pickedIds: string[]) => void;
    onClose: () => void;
};

/**
 * A line that opens under the note you tapped: tick one or more options, then confirm. The
 * pencil-and-eraser way to act on several things at once, instead of a pop-up. Escape or Cancel
 * closes it without changing anything.
 */
export function InlinePicker({
    prompt,
    options,
    confirmLabel,
    emptyLabel,
    onConfirm,
    onClose,
}: InlinePickerProps) {
    const [pickedIds, setPickedIds] = useState<string[]>([]);
    const firstOptionRef = useRef<HTMLButtonElement>(null);
    const picked = options.filter((option) => pickedIds.includes(option.id));

    useEffect(() => {
        firstOptionRef.current?.focus();
    }, []);

    const toggle = (id: string) => {
        setPickedIds((current) =>
            current.includes(id)
                ? current.filter((pickedId) => pickedId !== id)
                : [...current, id],
        );
    };

    return (
        <div
            role="group"
            aria-label={prompt}
            className="flex flex-wrap items-center gap-1.5 text-sm"
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    onClose();
                }
            }}
        >
            <span className="mr-1 text-muted">{prompt}</span>
            {options.map((option, index) => {
                const isPicked = pickedIds.includes(option.id);

                return (
                    <button
                        key={option.id}
                        ref={index === 0 ? firstOptionRef : undefined}
                        type="button"
                        aria-pressed={isPicked}
                        onClick={() => toggle(option.id)}
                        className={cn(
                            "inline-flex min-h-11 items-center gap-1 rounded-[3px] border px-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                            isPicked
                                ? "border-you-ink bg-you-soft text-you-ink"
                                : "border-line bg-surface text-ink",
                        )}
                    >
                        <CheckIcon
                            className={cn(
                                "size-4",
                                isPicked ? null : "opacity-0",
                            )}
                            aria-hidden="true"
                        />
                        {option.label}
                    </button>
                );
            })}
            <span className="flex basis-full flex-wrap gap-1.5 sm:ml-2 sm:basis-auto">
                <button
                    type="button"
                    disabled={picked.length === 0}
                    onClick={() => onConfirm(picked.map((option) => option.id))}
                    className="min-h-11 rounded-[3px] bg-ink px-3 font-semibold text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-40"
                >
                    {picked.length === 0 ? emptyLabel : confirmLabel(picked)}
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    className="min-h-11 rounded-[3px] px-3 font-semibold text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                    Cancel
                </button>
            </span>
        </div>
    );
}
