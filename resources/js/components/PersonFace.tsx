import { cn } from '@/lib/cn';
import { initialsOf } from './PersonChip';

/**
 * A person's face (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHCwie6bJ2bzaBzBHnXFWX):
 * their photo when they have one, else their initials in green (yours in blue). The size comes from
 * `className` (e.g. size-24); the initials scale with it through a text style (e.g. text-title).
 */
export function PersonFace({
    name,
    photoUrl,
    isYou = false,
    className,
}: {
    name: string;
    photoUrl: string | null | undefined;
    isYou?: boolean;
    className?: string;
}) {
    return (
        <span
            className={cn('grid flex-none place-items-center overflow-hidden rounded-full font-bold text-white', isYou ? 'bg-you' : 'bg-others', className)}
            aria-hidden="true"
        >
            {photoUrl ? <img src={photoUrl} alt="" className="size-full object-cover" draggable={false} /> : initialsOf(name)}
        </span>
    );
}
