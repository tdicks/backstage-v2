import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

/** Space kept between the bubble and the screen's edges, and between the bubble and its ?. */
const EDGE = 12;
const GAP = 10;

type Place = { left: number; top: number; arrowLeft: number; isBelow: boolean };

/**
 * A "what's this?" (agreed 2026-12-31, first for why a song is suggested on Home): a small purple ? that opens a solid purple bubble pointing at it, above the ? or
 * below it when there's no room above. It floats over the page, so nothing moves; a tap anywhere,
 * scrolling or Esc closes it, so only one is ever open. For a short bit of worth-knowing words
 * about one thing, never for something people need in order to act.
 */
export function WhatsThis({ label, children, className }: { /** What the ? asks, e.g. "Why Superstition is suggested". */ label: string; children: ReactNode; className?: string }) {
    const [isOpen, setIsOpen] = useState(false);
    const [place, setPlace] = useState<Place | null>(null);
    const button = useRef<HTMLButtonElement>(null);
    const bubble = useRef<HTMLDivElement>(null);
    const id = useId();

    useLayoutEffect(() => {
        if (!isOpen || !button.current || !bubble.current) {
            setPlace(null);

            return;
        }

        const mark = button.current.querySelector('span')?.getBoundingClientRect() ?? button.current.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = bubble.current;
        const middle = mark.left + mark.width / 2;
        const left = Math.max(EDGE, Math.min(middle - 24, window.innerWidth - width - EDGE));
        const isBelow = mark.top - height - GAP < EDGE;

        setPlace({ left, top: isBelow ? mark.bottom + GAP : mark.top - height - GAP, arrowLeft: middle - left, isBelow });
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const close = () => setIsOpen(false);
        const closeOutside = (event: PointerEvent) => {
            if (!button.current?.contains(event.target as Node)) {
                close();
            }
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                close();
                button.current?.focus();
            }
        };

        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('keydown', closeOnEscape);
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);

        return () => {
            document.removeEventListener('pointerdown', closeOutside);
            document.removeEventListener('keydown', closeOnEscape);
            window.removeEventListener('scroll', close, true);
            window.removeEventListener('resize', close);
        };
    }, [isOpen]);

    return (
        <>
            <button
                ref={button}
                type="button"
                onClick={() => setIsOpen((was) => !was)}
                aria-expanded={isOpen}
                aria-label={label}
                aria-describedby={isOpen ? id : undefined}
                className={cn(
                    '-my-3 -ml-2.5 inline-flex size-11 flex-none items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-hint',
                    className,
                )}
            >
                <span
                    aria-hidden="true"
                    className={cn(
                        'flex size-5 items-center justify-center rounded-full border-[1.5px] border-hint text-tag font-bold',
                        isOpen ? 'bg-hint text-white' : 'text-hint-ink',
                    )}
                >
                    ?
                </span>
            </button>
            {isOpen
                ? createPortal(
                      <div
                          ref={bubble}
                          id={id}
                          role="tooltip"
                          style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }}
                          className="fixed z-50 max-w-60 rounded-[12px] bg-hint px-3.5 py-2.5 text-body font-medium text-white shadow-(--note-shadow)"
                      >
                          {children}
                          {place ? (
                              <span
                                  aria-hidden="true"
                                  style={{ left: place.arrowLeft - 6 }}
                                  className={cn('absolute size-3 rotate-45 bg-hint', place.isBelow ? '-top-1.5' : '-bottom-1.5')}
                              />
                          ) : null}
                      </div>,
                      document.body,
                  )
                : null}
        </>
    );
}
