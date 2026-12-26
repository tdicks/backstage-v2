import { PlusIcon } from '@heroicons/react/24/outline';
import { CornerAction } from '@/components/CornerAction';
import { cn } from '@/lib/cn';

/**
 * The shortcut to a new set, at the top right of Sets and a jam's page (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/AteRC3GuPo9Hnz6EM7nHUu): the corner control's sign-only kind. It opens
 * the "+ Plan a set" or "+ Start a new set" card further down, which scrolls into view.
 */
export function NewSetPlus({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
    return (
        <CornerAction
            label={label}
            onClick={onClick}
            sign={<PlusIcon className="size-8" aria-hidden="true" />}
            className={cn(
                'ml-auto self-center',
                // The sign sits 8px into the gutter; on phones it also moves left of the Live control.
                'mr-[calc(var(--live-badge-room,0px)-0.5rem)] md:-mr-2',
                className,
            )}
        />
    );
}
