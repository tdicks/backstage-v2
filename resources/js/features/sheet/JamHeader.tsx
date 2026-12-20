import { MapPinIcon } from '@heroicons/react/20/solid';
import { useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { Confirmation } from '@/components/Confirmation';
import { StatusBadge, type Status } from '@/components/StatusBadge';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { jamDate, startTime } from '@/lib/dates';
import { JamDetailsForm, type JamField } from './JamDetailsForm';
import { messageOf, useDeleteJam, useUpdateJam, type JamSheet } from './queries';

function jamStatus(sheet: JamSheet): { status: Status; label?: string } {
    if (sheet.status === 'in_session') {
        return { status: 'on-now', label: 'In session' };
    }

    if (sheet.status === 'finished') {
        return { status: 'finished' };
    }

    return { status: sheet.is_taking_names ? 'taking-names' : 'not-taking-names' };
}

/** A bit of the header an admin can tap to change: faintly underlined, like a line to write on. */
function Changeable({ canChange, label, onChange, children }: { canChange: boolean; label: string; onChange: () => void; children: ReactNode }) {
    if (!canChange) {
        return <span>{children}</span>;
    }

    return (
        <button
            type="button"
            aria-label={label}
            onClick={onChange}
            className="border-b-[1.5px] border-dashed border-muted/45 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
            {children}
        </button>
    );
}

function setsInWords(count: number): string {
    return count === 1 ? 'Its set, and everyone’s names on it' : `All ${count} sets on it, and everyone’s names on them`;
}

/**
 * A jam's sheet header: name, when and where, who's hosting, and what it's about. Admins tap any
 * of it to change it in place, close or open sign-ups, and delete the jam at the bottom.
 */
export function JamHeader({ sheet }: { sheet: JamSheet }) {
    const { offerUndo, tell } = useUndo();
    const [editing, setEditing] = useState<JamField | null>(null);
    const updateJam = useUpdateJam(sheet.id, tell);
    const canChange = sheet.abilities.update;
    // A finished jam is a record: what's written can still be put right, but no blank prompts (agreed 2026-12-20).
    const canAdd = canChange && sheet.status !== 'finished';
    const badge = jamStatus(sheet);

    if (editing) {
        return (
            <div className="rounded-[4px] outline-2 outline-offset-8 outline-you-ink" role="group" aria-label="Changing this jam">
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

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="font-display text-2xl font-bold">
                    <Changeable canChange={canChange} label={`Change the name, ${sheet.name}`} onChange={() => setEditing('name')}>
                        {sheet.name}
                    </Changeable>
                </h1>
                <StatusBadge status={badge.status} label={badge.label} />
            </div>
            <p className="flex flex-wrap gap-x-1 text-sm text-muted">
                <Changeable canChange={canChange} label={`Change the date, ${jamDate(sheet.starts_on)}`} onChange={() => setEditing('starts_on')}>
                    {jamDate(sheet.starts_on)}
                </Changeable>
                {sheet.start_time || canChange ? (
                    <>
                        <span aria-hidden="true">·</span>
                        <Changeable
                            canChange={canChange}
                            label={sheet.start_time ? `Change the start time, ${startTime(sheet.start_time)}` : 'Add a start time'}
                            onChange={() => setEditing('start_time')}
                        >
                            {sheet.start_time ? startTime(sheet.start_time) : 'Add a time'}
                        </Changeable>
                    </>
                ) : null}
                {sheet.host ? <span>· hosted by {sheet.host.kind === 'you' ? 'you' : sheet.host.name}</span> : null}
            </p>
            {sheet.venue ? (
                <div className="flex flex-col items-start gap-2">
                    <div className="flex items-start gap-2 text-sm">
                        <MapPinIcon className="mt-0.5 size-[1.125rem] shrink-0 text-muted" aria-hidden="true" />
                        <div>
                            <Changeable canChange={canChange} label={`Change the venue, ${sheet.venue.name}`} onChange={() => setEditing('venue')}>
                                <span className="font-semibold">{sheet.venue.name}</span>
                            </Changeable>
                            {sheet.venue.address ? <p className="text-muted">{sheet.venue.address}</p> : null}
                        </div>
                    </div>
                    <a
                        href={sheet.venue.map_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[4px] border-[1.5px] border-muted/45 bg-transparent px-3 text-sm font-semibold text-you-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        <MapPinIcon className="size-4" aria-hidden="true" />
                        Open in Maps
                    </a>
                </div>
            ) : canAdd ? (
                <button type="button" onClick={() => setEditing('venue')} className="min-h-11 self-start text-sm font-semibold text-action-ink">
                    + Add a venue
                </button>
            ) : null}
            {sheet.description ? (
                <p className="max-w-prose text-sm">
                    <Changeable canChange={canChange} label="Change what this jam is about" onChange={() => setEditing('description')}>
                        {sheet.description}
                    </Changeable>
                </p>
            ) : canAdd ? (
                <button type="button" onClick={() => setEditing('description')} className="min-h-11 self-start text-sm font-semibold text-action-ink">
                    + Say what this jam is about
                </button>
            ) : null}
            {canChange && sheet.status !== 'finished' ? (
                <button
                    type="button"
                    onClick={toggleTakingNames}
                    className={cn(
                        'min-h-11 self-start text-sm font-semibold text-muted underline decoration-muted/45 underline-offset-4',
                        'focus-visible:outline-2 focus-visible:outline-ink',
                    )}
                >
                    {sheet.is_taking_names ? 'Close sign-ups' : 'Open sign-ups'}
                </button>
            ) : null}
        </div>
    );
}

/** At the bottom of the sheet, for admins: deleting the jam, confirmed by typing its name. */
export function DeleteJam({ sheet }: { sheet: JamSheet }) {
    const { tell } = useUndo();
    const navigate = useNavigate();
    const deleteJam = useDeleteJam();
    const [isConfirming, setIsConfirming] = useState(false);

    const lose = sheet.sets.length > 0 ? [setsInWords(sheet.sets.length), 'Who said they’re coming'] : ['Who said they’re coming'];

    return (
        <div className="paper mt-4 rounded-[4px] px-4 py-1">
            <button type="button" onClick={() => setIsConfirming(true)} className="min-h-11 text-sm font-semibold text-problem">
                Delete this jam
            </button>
            <Confirmation
                open={isConfirming}
                title={`Delete ${sheet.name}?`}
                lose={lose}
                keep="The songs stay in the songbook."
                confirmLabel="Delete jam"
                typeToConfirm={sheet.name}
                onKeep={() => setIsConfirming(false)}
                onConfirm={() => {
                    setIsConfirming(false);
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
        </div>
    );
}
