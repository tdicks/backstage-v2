import { ArrowUpOnSquareIcon, CalendarIcon, ChevronRightIcon, MapPinIcon } from '@heroicons/react/20/solid';
import { useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { Confirmation } from '@/components/Confirmation';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { jamDate, startTime } from '@/lib/dates';
import { JamDetailsForm, type JamField } from './JamDetailsForm';
import { messageOf, useDeleteJam, useUpdateJam, type JamSheet } from './queries';

type StatusDot = { label: string; dot: string; isLive?: boolean };

/** Beside the jam's name: a small coloured dot and a word or two, no box (agreed 2026-12-22). */
function jamStatus(sheet: JamSheet): StatusDot {
    if (sheet.status === 'in_session') {
        return { label: 'On now', dot: 'bg-emerald-400', isLive: true };
    }

    if (sheet.status === 'finished') {
        return { label: 'Finished', dot: 'bg-desk-muted' };
    }

    return sheet.is_taking_names ? { label: 'Sign-ups open', dot: 'bg-desk-action' } : { label: 'Sign-ups closed', dot: 'bg-desk-muted' };
}

/** "today", "tomorrow" or "in 4 days" for a jam in the next fortnight; nothing otherwise. */
export function daysAway(isoDate: string, today: Date = new Date()): string | null {
    const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
    const days = Math.round(
        (new Date(year, month - 1, day).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000,
    );

    if (days < 0 || days > 13) {
        return null;
    }

    return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

/** The jam's name, faintly underlined for people who can change it, like a line to write on. */
function Changeable({ canChange, label, onChange, children }: { canChange: boolean; label: string; onChange: () => void; children: ReactNode }) {
    if (!canChange) {
        return <span>{children}</span>;
    }

    return (
        <button
            type="button"
            aria-label={label}
            onClick={onChange}
            className="border-b-[1.5px] border-dashed border-current/45 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
            {children}
        </button>
    );
}

/** The rarer tools in a jam's details: small underlined words, like a song's tools. */
export function ToolWord({ children, onClick, tone }: { children: ReactNode; onClick: () => void; tone?: 'problem' }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'inline-flex min-h-10 items-center text-[13px] font-medium underline decoration-muted/40 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink',
                tone === 'problem' ? 'text-problem' : 'text-muted',
            )}
        >
            {children}
        </button>
    );
}

const detailLink =
    'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold whitespace-nowrap text-action-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

function setsInWords(count: number): string {
    return count === 1 ? 'Its set, and everyone’s names on it' : `All ${count} sets on it, and everyone’s names on them`;
}

/**
 * The top of a jam's sheet (agreed 2026-12-22, mock-up https://claude.ai/artifact/1Qs8VMduVWB3BLf6fEeNTe):
 * the name on the desk as the page's title with a dot for where it stands, then a slim box with when
 * and where, what it's about, and `children` (Are you going?). The when-and-where row opens the
 * details: the address, Maps · Calendar · Share, and the host's tools as small words. Starts closed.
 */
export function JamHeader({ sheet, children }: { sheet: JamSheet; children?: ReactNode }) {
    const { offerUndo, tell } = useUndo();
    const [editing, setEditing] = useState<JamField | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const updateJam = useUpdateJam(sheet.id, tell);
    const canChange = sheet.abilities.update;
    // A finished jam is a record: what's written can still be put right, but no blank prompts (agreed 2026-12-20).
    const canAdd = canChange && sheet.status !== 'finished';
    const status = jamStatus(sheet);

    if (editing) {
        return (
            <div className="paper rounded-[4px] px-4 py-4 outline-2 outline-offset-4 outline-you-ink" role="group" aria-label="Changing this jam">
                <JamDetailsForm jamId={sheet.id} focus={editing} onDone={() => setEditing(null)} />
            </div>
        );
    }

    const toggleTakingNames = () => {
        const wasTaking = sheet.is_taking_names;

        updateJam.mutate({ is_taking_names: !wasTaking });
        offerUndo({
            message: wasTaking ? 'Closed sign-ups' : 'Sign-ups open again',
            onUndo: () => updateJam.mutate({ is_taking_names: wasTaking }),
        });
    };

    const share = () => {
        const url = `${window.location.origin}/jams/${sheet.id}`;

        if (typeof navigator.share === 'function') {
            void navigator.share({ title: sheet.name, url }).catch(() => undefined);
        } else {
            void navigator.clipboard?.writeText(url).then(
                () => tell('Link copied'),
                () => tell(url),
            );
        }
    };

    const when = [jamDate(sheet.starts_on), sheet.start_time ? startTime(sheet.start_time) : null].filter(Boolean).join(' · ');
    const isLive = sheet.status === 'in_session';
    const away = sheet.status === 'upcoming' ? daysAway(sheet.starts_on) : null;
    const host = sheet.host ? (sheet.host.kind === 'you' ? 'you' : sheet.host.name) : null;
    const tools = canChange || sheet.abilities.delete;

    return (
        <>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-desk-ink">
                <h1 className="font-display text-3xl leading-tight font-bold">
                    <Changeable canChange={canChange} label={`Change the name, ${sheet.name}`} onChange={() => setEditing('name')}>
                        {sheet.name}
                    </Changeable>
                </h1>
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
                    <span className={cn('size-2 rounded-full', status.dot, status.isLive && 'ring-3 ring-emerald-400/25')} aria-hidden="true" />
                    {status.label}
                </span>
            </div>
            <header className="paper flex flex-col rounded-[4px] px-4 pt-1 pb-3">
                <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setIsOpen(!isOpen)}
                    className="-mx-1 flex min-h-11 items-center gap-2 rounded-[2px] px-1 text-left text-[15px] focus-visible:outline-2 focus-visible:outline-ink"
                >
                    <span className="min-w-0 flex-1">
                        <b className="font-semibold">{isLive ? `Tonight${sheet.start_time ? ` · started ${startTime(sheet.start_time)}` : ''}` : when}</b>
                        {sheet.venue ? <span>{` · ${sheet.venue.name}`}</span> : null}
                        {away ? <span className="text-muted">{` · ${away}`}</span> : null}
                    </span>
                    <ChevronRightIcon
                        className={cn('size-5 flex-none text-muted transition-transform motion-reduce:transition-none', isOpen && 'rotate-90')}
                        aria-hidden="true"
                    />
                </button>
                {sheet.description ? (
                    <p className="mb-2 max-w-prose text-sm whitespace-pre-line">
                        <Changeable canChange={canChange} label="Change what this jam is about" onChange={() => setEditing('description')}>
                            {sheet.description}
                        </Changeable>
                    </p>
                ) : null}
                {isOpen ? (
                    <div className="line-open mb-2 flex flex-col border-t border-rule pt-2" role="group" aria-label={`${sheet.name}: details`}>
                        {sheet.venue || host ? (
                            <p className="text-sm">
                                {sheet.venue ? (
                                    <>
                                        <b className="font-semibold">{sheet.venue.name}</b>
                                        {sheet.venue.address ? `, ${sheet.venue.address}` : null}
                                        <br />
                                    </>
                                ) : null}
                                {host ? <span className="text-muted">Hosted by {host}</span> : null}
                            </p>
                        ) : null}
                        <div className="flex flex-wrap gap-x-4">
                            {sheet.venue ? (
                                <a href={sheet.venue.map_url} target="_blank" rel="noopener noreferrer" className={detailLink}>
                                    <MapPinIcon className="size-5" aria-hidden="true" />
                                    Maps
                                </a>
                            ) : null}
                            {sheet.status === 'finished' ? null : (
                                <a href={`/api/v1/jams/${sheet.id}/calendar`} aria-label={`Add ${sheet.name} to your calendar`} className={detailLink}>
                                    <CalendarIcon className="size-5" aria-hidden="true" />
                                    Calendar
                                </a>
                            )}
                            <button type="button" onClick={share} className={detailLink}>
                                <ArrowUpOnSquareIcon className="size-5" aria-hidden="true" />
                                Share
                            </button>
                        </div>
                        {tools ? (
                            <div className="flex flex-wrap gap-x-4">
                                {canChange ? <ToolWord onClick={() => setEditing(sheet.venue ? 'starts_on' : 'venue')}>Change details</ToolWord> : null}
                                {canAdd && !sheet.description ? <ToolWord onClick={() => setEditing('description')}>+ Say what it’s about</ToolWord> : null}
                                {canAdd ? <ToolWord onClick={toggleTakingNames}>{sheet.is_taking_names ? 'Close sign-ups' : 'Open sign-ups'}</ToolWord> : null}
                                {sheet.abilities.delete ? (
                                    <ToolWord tone="problem" onClick={() => setIsDeleting(true)}>
                                        Delete jam
                                    </ToolWord>
                                ) : null}
                            </div>
                        ) : null}
                    </div>
                ) : null}
                {children}
            </header>
            {sheet.abilities.delete ? <DeleteJam sheet={sheet} isConfirming={isDeleting} onKeep={() => setIsDeleting(false)} /> : null}
        </>
    );
}

/** Deleting the jam, from "Delete jam" in its details: confirmed by typing its name. */
function DeleteJam({ sheet, isConfirming, onKeep }: { sheet: JamSheet; isConfirming: boolean; onKeep: () => void }) {
    const { tell } = useUndo();
    const navigate = useNavigate();
    const deleteJam = useDeleteJam();

    const lose = sheet.sets.length > 0 ? [setsInWords(sheet.sets.length), 'Who said they’re coming'] : ['Who said they’re coming'];

    return (
        <Confirmation
            open={isConfirming}
            title={`Delete ${sheet.name}?`}
            lose={lose}
            keep="The songs stay in the songbook."
            confirmLabel="Delete jam"
            typeToConfirm={sheet.name}
            onKeep={onKeep}
            onConfirm={() => {
                onKeep();
                deleteJam.mutate(
                    { jamId: sheet.id, name: sheet.name },
                    {
                        onSuccess: () => {
                            tell(`Deleted ${sheet.name}`);
                            void navigate({ to: '/jams' });
                        },
                        onError: (error) => tell(messageOf(error, "Couldn't delete the jam.")),
                    },
                );
            }}
        />
    );
}
