import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/** How long the toast stays before the change becomes final. */
export const UNDO_TIMEOUT_MS = 6000;

type UndoOffer = {
    /** What happened, in the person's terms, e.g. "Took your name off Valerie". */
    message: string;
    /** Puts things back as they were. Without it the toast just tells the person what happened. */
    onUndo?: () => void;
};

type UndoContextValue = {
    offerUndo: (offer: UndoOffer & { onUndo: () => void }) => void;
    /** Says what happened, e.g. "Sam got there first", with no Undo. */
    tell: (message: string) => void;
};

const UndoContext = createContext<UndoContextValue | null>(null);

/**
 * Removals happen straight away and offer an Undo instead of asking first.
 * Wrap the app in this once; call `useUndo().offerUndo(...)` after a removal.
 */
export function UndoProvider({ children }: { children: ReactNode }) {
    const [offer, setOffer] = useState<(UndoOffer & { id: number }) | null>(null);
    const nextId = useRef(0);

    const offerUndo = useCallback((next: UndoOffer) => {
        nextId.current += 1;
        setOffer({ ...next, id: nextId.current });
    }, []);

    useEffect(() => {
        if (offer === null) {
            return;
        }

        const timer = window.setTimeout(() => setOffer(null), UNDO_TIMEOUT_MS);

        return () => window.clearTimeout(timer);
    }, [offer]);

    const tell = useCallback((message: string) => offerUndo({ message }), [offerUndo]);
    const value = useMemo(() => ({ offerUndo, tell }), [offerUndo, tell]);

    return (
        <UndoContext.Provider value={value}>
            {children}
            <div
                role="status"
                aria-live="polite"
                className="stays-put-toast pointer-events-none fixed inset-x-0 bottom-[calc(5rem+var(--home-bar-room))] z-50 flex justify-center px-4 md:bottom-6 [[data-live-view]_&]:bottom-[calc(1rem+var(--home-bar-room))]"
            >
                {offer ? (
                    <div
                        key={offer.id}
                        style={{ animationDuration: `${UNDO_TIMEOUT_MS}ms` }}
                        className="toast-life pointer-events-auto flex min-h-12 w-full max-w-md items-center gap-3 rounded-xl bg-ink py-1 pr-1 pl-4 text-surface shadow-lg"
                    >
                        <span className="flex min-h-11 flex-1 items-center text-body">{offer.message}</span>
                        {offer.onUndo ? (
                            <button
                                type="button"
                                className="min-h-11 rounded-lg px-4 font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-surface"
                                onClick={() => {
                                    offer.onUndo?.();
                                    setOffer(null);
                                }}
                            >
                                Undo
                            </button>
                        ) : null}
                    </div>
                ) : null}
            </div>
        </UndoContext.Provider>
    );
}

export function useUndo(): UndoContextValue {
    const context = useContext(UndoContext);

    if (context === null) {
        throw new Error('useUndo must be used inside an UndoProvider.');
    }

    return context;
}
