import { useState } from 'react';
import { useUndo } from '@/components/UndoToast';
import type { JamSheet } from './queries';
import { filledButton, plainButton } from '@/components/buttons';
import { useSetWrite } from './setQueries';
import { tonightBySet } from './tonight';
import { useTonight } from './tonightQueries';

/**
 * "Finish the jam" at the bottom of the sheet, for the host and admins while it's on. It lists the
 * songs nobody ticked off, each with ✓ Played, then finishes the jam (which locks the sheet), with
 * Undo. It never finishes by itself. Once finished, the host and admins get "Open the jam again".
 */
export function FinishJam({ sheet }: { sheet: JamSheet }) {
    const { offerUndo, tell } = useUndo();
    const night = useTonight(sheet.id, tell);
    const setWrite = useSetWrite(sheet.id, tell);
    const [isOpen, setIsOpen] = useState(false);

    if (sheet.status === 'finished' && sheet.abilities.reopen_jam) {
        // For a jam finished by mistake, after the Undo has gone (agreed 2026-12-20).
        return (
            <button
                type="button"
                onClick={() =>
                    void night
                        .mutateAsync({ kind: 'reopen' })
                        .then(() =>
                            offerUndo({ message: `${sheet.name} is on again`, onUndo: () => void night.mutateAsync({ kind: 'finish' }).catch(() => null) }),
                        )
                        .catch(() => null)
                }
                className="min-h-11 self-center text-body font-semibold text-desk-muted underline decoration-desk-muted/50 underline-offset-4 focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                Open the jam again
            </button>
        );
    }

    if (!sheet.abilities.finish_jam || sheet.status !== 'in_session') {
        return null;
    }

    const tonight = tonightBySet(sheet);
    const unticked = sheet.sets
        .filter((set) => tonight.get(set.id)?.state !== 'skipped')
        .flatMap((set) => set.songs.filter((song) => song.played_at === null).map((song) => ({ set, song })));

    if (!isOpen) {
        return (
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="min-h-12 rounded-[4px] border-[1.5px] border-desk-ink/40 font-semibold text-desk-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-ink"
            >
                Finish the jam
            </button>
        );
    }

    return (
        <section className="paper rounded-[4px] px-4 py-3" aria-label="Finish the jam">
            <h2 className="text-heading">Finish the jam</h2>
            {unticked.length > 0 ? (
                <>
                    <p className="mt-1 text-body text-muted">These weren't ticked off. Tick any that were played; the rest stay unplayed.</p>
                    <ul className="my-2 flex flex-col gap-1.5">
                        {unticked.map(({ set, song }) => (
                            <li key={song.id} className="flex min-h-11 items-center gap-2 rounded-[3px] border border-rule py-1 pr-1 pl-2.5 text-body">
                                <span className="flex min-w-0 flex-col leading-tight">
                                    <b className="font-semibold">{song.title}</b>
                                    <span className="text-detail text-muted">
                                        {set.name}
                                        {song.is_skipped ? ' · skipped' : ''}
                                    </span>
                                </span>
                                {set.abilities.tick_off ? (
                                    <button
                                        type="button"
                                        aria-label={`${song.title} was played`}
                                        className="ml-auto inline-flex min-h-9 shrink-0 items-center rounded-[3px] border border-rule bg-surface px-2.5 text-detail font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ink"
                                        onClick={() => {
                                            void setWrite.mutateAsync({ kind: 'tick-off', setSongId: song.id, played: true }).catch(() => null);
                                            offerUndo({
                                                message: `${song.title} ticked off as played`,
                                                onUndo: () =>
                                                    void setWrite.mutateAsync({ kind: 'tick-off', setSongId: song.id, played: false }).catch(() => null),
                                            });
                                        }}
                                    >
                                        ✓ Played
                                    </button>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                </>
            ) : (
                <p className="mt-1 mb-2 text-body text-muted">Everything's ticked off.</p>
            )}
            {/* The pair: the plain word, then the filled button, at the right. */}
            <div className="flex items-center justify-end gap-2">
                <button type="button" className={plainButton} onClick={() => setIsOpen(false)}>
                    Not yet
                </button>
                <button
                    type="button"
                    className={filledButton}
                    onClick={() => {
                        setIsOpen(false);
                        void night
                            .mutateAsync({ kind: 'finish' })
                            .then(() =>
                                offerUndo({
                                    message: `${sheet.name} finished · the sheet is locked`,
                                    onUndo: () => void night.mutateAsync({ kind: 'reopen' }).catch(() => null),
                                }),
                            )
                            .catch(() => null);
                    }}
                >
                    Finish the jam
                </button>
            </div>
        </section>
    );
}
