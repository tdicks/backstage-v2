import { MagnifyingGlassIcon } from '@heroicons/react/20/solid';

/** The search box on the desk, the same on Sets and on a jam (agreed 2026-12-24). */
export function SearchBox({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
    return (
        <label className="flex min-h-12 items-center gap-2 rounded-[4px] bg-surface px-3 text-ink focus-within:outline-2 focus-within:outline-you-ink">
            <MagnifyingGlassIcon className="size-5 text-muted" aria-hidden="true" />
            <span className="sr-only">{label}</span>
            <input
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className="min-h-11 w-full bg-transparent text-input outline-none placeholder:text-muted"
            />
        </label>
    );
}
