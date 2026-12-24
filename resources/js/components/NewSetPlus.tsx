import { PlusIcon } from '@heroicons/react/24/outline';
import { cn } from '@/lib/cn';

/**
 * The shortcut to a new set, at the top right of Sets and a jam's page (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/AteRC3GuPo9Hnz6EM7nHUu): just the sign, thin and desk amber, a 44px tap.
 * It opens the "+ Plan a set" or "+ Start a new set" card further down, which scrolls into view.
 */
export function NewSetPlus({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
    return (
        <button
            type="button"
            aria-label={label}
            onClick={onClick}
            className={cn(
                'ml-auto grid size-11 flex-none place-items-center self-center rounded-[4px] text-desk-action focus-visible:outline-2 focus-visible:outline-desk-ink',
                // The sign sits 8px into the gutter; on phones it also moves left of the Live badge.
                'mr-[calc(var(--live-badge-room,0px)-0.5rem)] md:-mr-2',
                className,
            )}
        >
            <PlusIcon className="size-8" aria-hidden="true" />
        </button>
    );
}
