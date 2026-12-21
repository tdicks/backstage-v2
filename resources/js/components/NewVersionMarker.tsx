import { useNewVersion } from '@/lib/newVersion';

/**
 * "New version · Reload" once a newer build is live (agreed 2026-12-21, mock-up
 * https://claude.ai/artifact/NFW5VVJqmBr1hx2z2Nygga). Floating on phones, where there's no header.
 */
export function NewVersionMarker({ floating = false }: { floating?: boolean }) {
    const isNewer = useNewVersion();

    if (!isNewer) {
        return null;
    }

    return (
        <p
            className={
                floating
                    ? 'pointer-events-auto inline-flex items-center gap-2 rounded-full bg-surface py-1 pr-1 pl-3.5 text-xs font-semibold text-ink shadow-(--note-shadow)'
                    : 'inline-flex items-center gap-2 text-xs font-semibold text-desk-ink'
            }
        >
            New version
            <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-8 items-center rounded-full bg-desk-action px-3 font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
                Reload
            </button>
        </p>
    );
}
