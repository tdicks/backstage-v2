import type { ComponentType, ReactNode, SVGProps } from 'react';
import { cn } from '@/lib/cn';

/**
 * One fact under a jam's or a set's name, with the icon that means it (agreed 2026-12-23): ticket =
 * which jam, calendar = when, pin = where, list = sets, person or people = who runs it.
 */
export function Fact({ Icon, children, className }: { Icon: ComponentType<SVGProps<SVGSVGElement>>; children: ReactNode; className?: string }) {
    return (
        <span className={cn('mt-1 flex items-center gap-2 text-body first:mt-0', className)}>
            <Icon className="size-4 flex-none text-muted" aria-hidden="true" />
            <span className="min-w-0">{children}</span>
        </span>
    );
}
