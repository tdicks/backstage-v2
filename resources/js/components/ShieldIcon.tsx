/** The shield on things only the jam's host and admins can do, carried over from v1. */
export function ShieldIcon({ className = 'size-4 shrink-0' }: { className?: string }) {
    return (
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className={className}>
            <path
                fillRule="evenodd"
                d="M10.339 2.083a.75.75 0 0 0-.678 0L3.93 4.78a.75.75 0 0 0-.43.677v3.938a9.026 9.026 0 0 0 4.228 7.67l1.86 1.163a.75.75 0 0 0 .794 0l1.86-1.163A9.026 9.026 0 0 0 16.5 9.395V5.457a.75.75 0 0 0-.43-.677L10.34 2.083Z"
                clipRule="evenodd"
            />
        </svg>
    );
}
