import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/20/solid';
import { useRef } from 'react';

/**
 * The search box on the desk, the same on Jams, Sets, Songbook, People and a jam (agreed 2026-12-24).
 * Once something is typed, × clears it and leaves you in the box to type again (agreed 2026-12-30).
 */
export function SearchBox({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
    const input = useRef<HTMLInputElement>(null);

    return (
        <div className="flex min-h-12 items-center rounded-[4px] bg-surface text-ink focus-within:outline-2 focus-within:outline-you-ink">
            <label className="flex min-w-0 flex-1 items-center gap-2 pl-3">
                <MagnifyingGlassIcon className="size-5 flex-none text-muted" aria-hidden="true" />
                <span className="sr-only">{label}</span>
                <input
                    ref={input}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    placeholder={placeholder}
                    className="min-h-11 w-full bg-transparent text-input outline-none placeholder:text-muted"
                />
            </label>
            {value !== '' ? (
                <button
                    type="button"
                    aria-label="Clear the search"
                    onClick={() => {
                        onChange('');
                        input.current?.focus();
                    }}
                    className="flex size-11 flex-none items-center justify-center rounded-[4px] text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
                >
                    <XMarkIcon className="size-5" aria-hidden="true" />
                </button>
            ) : (
                <span className="w-3 flex-none" aria-hidden="true" />
            )}
        </div>
    );
}
