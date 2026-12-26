import { deskLink } from '@/features/auth/AuthPage';

/**
 * Under a filtered list on the desk, what's hidden and the way back to all of it: "Showing sets
 * you're on: 2 of 7. See all sets" (agreed 2026-12-26, mock-up https://claude.ai/artifact/PtmjXikBJEqD2uoKVj83ci).
 */
export function FilteredNote({ words, action, onAction }: { words: string; action: string; onAction: () => void }) {
    return (
        <p className="mt-1 border-t border-dashed border-desk-ink/35 pt-3 text-body text-desk-muted">
            {words}{' '}
            <button type="button" onClick={onAction} className={`${deskLink} whitespace-nowrap`}>
                {action}
            </button>
        </p>
    );
}
