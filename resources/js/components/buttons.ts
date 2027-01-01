/**
 * The button pair (agreed 2026-12-23): one filled amber button for the main way forward, and a
 * plain word for the other, the plain word first, both at the right. The only filled colour is amber.
 */
export const filledButton =
    'inline-flex min-h-11 items-center justify-center rounded-[4px] bg-action px-4 text-body font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-45';

/** The other answer in a button pair, as a plain word. */
export const plainButton =
    'inline-flex min-h-11 items-center justify-center px-2 text-body font-semibold text-ink focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-45';

/**
 * A third answer beside the pair, when a line offers one more way forward than two (agreed
 * 2026-12-21 for "I'm interested"): outlined, between the plain word and the filled button.
 */
export const outlinedButton =
    'inline-flex min-h-11 items-center justify-center rounded-[4px] border-[1.5px] border-line px-4 text-body font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-45';
