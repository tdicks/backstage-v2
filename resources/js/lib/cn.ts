import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** The text styles from app.css, by job (design language, agreed 2026-12-23; section added 2026-12-26). */
export const textStyles = ['title', 'section', 'heading', 'body', 'detail', 'tag', 'input'] as const;

/**
 * Told about the text styles, so `text-detail` counts as a size, not a colour: otherwise
 * `cn('text-detail', 'text-muted')` would drop the size.
 */
const twMerge = extendTailwindMerge({ extend: { theme: { text: [...textStyles] } } });

/** Joins class names, letting later Tailwind classes win over earlier ones. */
export function cn(...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs));
}
