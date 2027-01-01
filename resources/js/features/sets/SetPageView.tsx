import { LockClosedIcon, LockOpenIcon } from '@heroicons/react/20/solid';
import { useKeepTappedInPlace } from '@/lib/useKeepTappedInPlace';
import { Placeholder } from '@/components/Placeholder';
import { BackLink, cameFrom } from '@/components/BackLink';
import { cn } from '@/lib/cn';
import { roomForLiveBadge } from '@/lib/liveCorner';
import { CornerAction } from '@/components/CornerAction';
import { ShieldCheckIcon } from '@heroicons/react/24/outline';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarIcon, TicketIcon } from '@heroicons/react/24/outline';
import { Fact } from '@/components/Fact';
import { Link, useCanGoBack, useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { meQueryOptions } from '@/features/auth/queries';
import { SongOnSheet, type OpenLine } from '@/features/sheet/JamSheetView';
import { asShown } from '@/features/sheet/editAs';
import { LiveSheetProvider } from '@/features/sheet/liveSheet';
import {
    jamQueryOptions,
    jamsQueryOptions,
    messageOf,
    useSignUp,
    useTakeNameOff,
    useUndoUnlessChanged,
    type JamSheet,
    type SheetSet,
    type SheetSlot,
    type SheetSong,
} from '@/features/sheet/queries';
import { otherSetsWith } from '@/features/sheet/sameSong';
import { SetOnSheet, type OptionRowName, type SetOptionsState } from '@/features/sheet/SetOnSheet';
import { ordinal, seesRunningOrder, tonightBySet } from '@/features/sheet/tonight';
import { ApiError } from '@/lib/api/client';
import { jamDate } from '@/lib/dates';
import { setStatus, StatusDot } from '@/lib/status';
import { usePageTips } from '@/features/tips/PageTips';
import { listInWords } from '@/lib/words';
import { plannedSetOptions, useMoveSet } from './queries';

/** "Only you and Jo can see this set until scheduled": whoever runs the set, collaborates, is on a part or is asked to play one. */
function whoSees(set: SheetSet): string {
    if (set.is_looking_for_performers) {
        return 'Everyone can see this set and sign up';
    }

    const names = new Map<number, string>();

    const onParts = set.songs.flatMap((song) => song.slots.flatMap((slot) => [slot.person, ...slot.asks.map((ask) => ask.person)]));

    for (const person of [set.owner, ...set.helpers, ...onParts]) {
        if (person && person.kind !== 'guest' && person.kind !== 'you') {
            names.set(person.id, person.name.split(' ')[0] ?? person.name);
        }
    }

    const others = [...names.values()];
    const said = others.length > 3 ? [`${others.length} others`] : others;

    return `Only ${listInWords(['you', ...said])} can see this set until scheduled`;
}

/**
 * A set's own page, the same for every set, planned or on a jam (agreed 2026-12-23, mock-up
 * https://claude.ai/artifact/QuhjbjbvMeY9CQnKbpeTPa): its name on the desk with where it stands,
 * a box saying where it sits with what it's about and who runs it, then its songs. A set on a jam
 * is read from that jam's sheet, so a change here shows on the jam and arrives live like it does
 * there; a planned set has its own one-set sheet.
 */
export function SetPageView({ setId }: { setId: number }) {
    const { data: placed } = useQuery(plannedSetOptions(setId));
    // Kept here, so the cog, its open row and editing stay as they are when a change moves the set.
    const showing = useState(false);
    const row = useState<OptionRowName | null>(null);
    const editing = useState(false);
    const editAs = placed?.sets[0]?.edit_as ?? null;
    const owner = placed?.sets[0]?.owner.name ?? '';
    const [isEditing, setIsEditing] = editing;

    // Done closes the cog too.
    const toggleEditing = () => {
        setIsEditing(!isEditing);
        showing[1](false);
        row[1](null);
    };

    return (
        <>
            <div className="flex items-center lg:col-start-1">
                <BackLink to="/sets" label="Sets" />
                {editAs !== null ? <EditAsButton isEditing={isEditing} label={`${owner}’s set as ${editAs}`} onClick={toggleEditing} /> : null}
            </div>
            <SetPageBody setId={setId} kept={{ options: { showing, row }, editing }} />
        </>
    );
}

/**
 * The jam's host or an admin on someone else's set: "Edit" at the top right, where the + sits on
 * other pages (agreed 2026-12-24, mock-up https://claude.ai/artifact/A2FE4fkvgYhFzt5zhPg6k9). It
 * unlocks the whole set, songs included, and marks both boxes; it becomes a filled "Done".
 */
function EditAsButton({ isEditing, label, onClick }: { isEditing: boolean; label: string; onClick: () => void }) {
    return (
        <CornerAction
            onClick={onClick}
            isPressed={isEditing}
            label={isEditing ? 'Done editing' : `Edit ${label}`}
            sign={<ShieldCheckIcon className={isEditing ? 'size-4' : 'size-5'} aria-hidden="true" />}
            word={isEditing ? 'Done' : 'Edit'}
            // On phones Edit moves left of the Live control, so it never covers it.
            className={cn('ml-auto', roomForLiveBadge)}
        />
    );
}

function SetPageBody({ setId, kept }: { setId: number; kept: KeptState }) {
    const { data: placed, error, isPending } = useQuery(plannedSetOptions(setId));
    const { data: me } = useQuery(meQueryOptions());
    const jamId = placed?.sets[0]?.jam_id ?? null;

    if (isPending) {
        return <Placeholder label="Opening the set" rows={1} shape="card" />;
    }

    // Deleted (or no longer shared with you) while the page was open: it's gone, whatever was on show.
    if (placed !== undefined && error instanceof ApiError && error.status === 404) {
        return <p className="text-body text-desk-muted">This set isn't here any more.</p>;
    }

    if (placed === undefined) {
        return <p className="text-body text-desk-muted">{messageOf(error, "Couldn't open that set.")}</p>;
    }

    // A planned set has its own live channel (agreed 2026-12-23); a scheduled one hears its jam's.
    return jamId === null ? (
        <LiveSheetProvider jamId={placed.id} me={me ? { id: me.id, name: me.name } : undefined}>
            <PlannedSet setId={setId} sheet={placed} kept={kept} />
        </LiveSheetProvider>
    ) : (
        <SetOnJam setId={setId} jamId={jamId} kept={kept} />
    );
}

type KeptState = { options: SetOptionsState; editing: [boolean, (isEditing: boolean) => void] };

/** A scheduled set, from its jam's sheet. */
function SetOnJam({ setId, jamId, kept }: { setId: number; jamId: number; kept: KeptState }) {
    const queryClient = useQueryClient();
    const { data: sheet, error, isPending } = useQuery(jamQueryOptions(jamId));
    const { data: me } = useQuery(meQueryOptions());
    const set = sheet?.sets.find((candidate) => candidate.id === setId);

    // Gone from the jam (unscheduled, moved or deleted, here or by someone else): find where it is now.
    const isMissing = sheet !== undefined && set === undefined;
    useEffect(() => {
        if (isMissing) {
            void queryClient.invalidateQueries({ queryKey: plannedSetOptions(setId).queryKey });
        }
    }, [isMissing, queryClient, setId]);

    if (isPending || isMissing) {
        return <Placeholder label="Opening the set" rows={1} shape="card" />;
    }

    if (sheet === undefined || set === undefined) {
        return <p className="text-body text-desk-muted">{messageOf(error, "Couldn't open that set.")}</p>;
    }

    return (
        <LiveSheetProvider jamId={sheet.id} me={me ? { id: me.id, name: me.name } : undefined}>
            <SetPage sheet={sheet} actual={set} kept={kept} />
        </LiveSheetProvider>
    );
}

/** The page itself: the set's card laid out as a page, with its songs. */
function SetPage({ sheet, actual, kept, scheduleChoices }: { sheet: JamSheet; actual: SheetSet; kept: KeptState; scheduleChoices?: ReactNode }) {
    const [open, setOpen] = useState<OpenLine | null>(null);
    useKeepTappedInPlace(open);
    const [isEditing] = kept.editing;
    const router = useRouter();
    const navigate = useNavigate();
    const canGoBack = useCanGoBack();
    const from = useRouterState({ select: (state) => state.location.state.from });
    const { offerUndo, tell } = useUndo();
    const signUp = useSignUp(sheet.id, tell);
    const takeNameOff = useTakeNameOff(sheet.id, tell);
    const unlessChanged = useUndoUnlessChanged(sheet.id, tell);
    const set = asShown(actual, isEditing);
    const isPlanned = set.jam_id === null;
    const tonight = isPlanned ? undefined : tonightBySet(sheet).get(set.id);
    const isLive = sheet.status === 'in_session';
    const pageTips = usePageTips('set', { isPaused: isLive });
    const now = sheet.tonight?.now ?? null;
    // Places are the host's and admins' (user decision 2027-01-01).
    const place = seesRunningOrder(sheet) ? sheet.sets.findIndex((candidate) => candidate.id === set.id) + 1 : 0;

    const takeOff = (song: SheetSong, slot: SheetSlot) => {
        takeNameOff.mutate({ slotId: slot.id });
        setOpen(null);
        offerUndo({
            message: `Removed you from ${slot.part.name.toLowerCase()} on ${song.title}`,
            onUndo: unlessChanged(slot.id, null, () => signUp.mutate({ slotId: slot.id })),
        });
    };

    const alsoOnFor = (song: SheetSong) => {
        const others = isPlanned || sheet.status === 'finished' ? [] : otherSetsWith(sheet, song.song_id, set.id);

        return others.length > 0 ? `Also on ${listInWords(others.map((other) => other.set.name))}` : null;
    };

    // Deleted here: back where the page was opened from, or its natural home.
    const leave = () => {
        if (from !== undefined && canGoBack) {
            router.history.back();
        } else if (isPlanned) {
            void navigate({ to: '/sets' });
        } else {
            void navigate({ to: '/jams/$jamId', params: { jamId: sheet.id } });
        }
    };

    const where = isPlanned ? (
        <Fact Icon={TicketIcon} className="text-muted">
            Not scheduled yet
        </Fact>
    ) : (
        <>
            <Fact Icon={TicketIcon}>
                <Link
                    to="/jams/$jamId"
                    params={{ jamId: sheet.id }}
                    state={cameFrom(set.name)}
                    className="font-semibold underline decoration-muted/45 underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-ink"
                >
                    {sheet.name}
                </Link>
            </Fact>
            <Fact Icon={CalendarIcon}>
                {jamDate(sheet.starts_on)}
                {tonight === undefined && place > 0 && sheet.status !== 'finished' ? ` · ${ordinal(place)} up` : null}
            </Fact>
        </>
    );

    return (
        <div className="flex flex-col gap-3 lg:contents">
            <SetOnSheet
                layout="page"
                jamId={sheet.id}
                set={set}
                isJamTakingNames={isPlanned ? false : sheet.is_taking_names && sheet.status !== 'finished'}
                tonight={tonight}
                isEditing={isEditing}
                titleAside={pageTips.button}
                tips={pageTips.note}
                status={
                    <StatusDot
                        status={setStatus(
                            { is_planned: isPlanned, is_taking_names: set.is_taking_names_on_set, is_looking_for_performers: set.is_looking_for_performers },
                            isPlanned ? null : { status: sheet.status, is_taking_names: sheet.is_taking_names },
                        )}
                        className="text-detail font-semibold text-desk-ink"
                    />
                }
                where={where}
                scheduleChoices={scheduleChoices}
                optionsState={kept.options}
                onDeleted={leave}
                onRestored={() => void navigate({ to: '/sets/$setId', params: { setId: set.id }, state: from === undefined ? undefined : cameFrom(from) })}
                note={
                    isPlanned ? (
                        <p className="mt-2 flex items-center gap-1 text-detail text-muted">
                            {set.is_looking_for_performers ? (
                                <LockOpenIcon className="size-3.5 flex-none" aria-hidden="true" />
                            ) : (
                                <LockClosedIcon className="size-3.5 flex-none" aria-hidden="true" />
                            )}
                            {whoSees(set)}
                        </p>
                    ) : undefined
                }
            >
                {set.songs.map((song) => (
                    <SongOnSheet
                        key={song.id}
                        jamId={sheet.id}
                        set={set}
                        song={song}
                        open={open?.songId === song.id ? open : null}
                        onOpen={setOpen}
                        onSignUp={(slot) => signUp.mutate({ slotId: slot.id })}
                        onTakeOff={(slot) => takeOff(song, slot)}
                        isNow={now?.set_song_id === song.id}
                        isLive={isLive}
                        alsoOn={alsoOnFor(song)}
                    />
                ))}
            </SetOnSheet>
        </div>
    );
}

/** A planned set, on its own one-set sheet; whoever runs it schedules it from Options. */
function PlannedSet({ setId, sheet, kept }: { setId: number; sheet: JamSheet; kept: KeptState }) {
    const set = sheet.sets[0];
    const { offerUndo, tell } = useUndo();
    const moveSet = useMoveSet(tell);
    const { data: jams } = useQuery({ ...jamsQueryOptions(), enabled: set?.abilities.put_on_jam === true });
    const upcoming = (jams?.jams ?? []).filter((jam) => jam.status !== 'finished').sort((a, b) => a.starts_on.localeCompare(b.starts_on));

    if (set === undefined) {
        return <p className="text-body text-desk-muted">Deleted.</p>;
    }

    // It stays on this page, now on the jam; Undo brings it back to planned.
    const putOn = (jam: { id: number; name: string }) =>
        void moveSet
            .mutateAsync({ setId, fromJamId: null, toJamId: jam.id })
            .then(() =>
                offerUndo({ message: `Scheduled ${set.name} for ${jam.name}`, onUndo: () => moveSet.mutate({ setId, fromJamId: jam.id, toJamId: null }) }),
            )
            .catch(() => null);

    return (
        <SetPage
            sheet={sheet}
            actual={set}
            kept={kept}
            scheduleChoices={
                set.abilities.put_on_jam ? (
                    jams === undefined ? (
                        <p className="text-body text-muted">Finding jams…</p>
                    ) : upcoming.length === 0 ? (
                        <p className="text-body text-muted">No jams coming up yet.</p>
                    ) : (
                        <ul aria-label="Schedule for a jam">
                            {upcoming.map((jam) => (
                                <li key={jam.id}>
                                    <button
                                        type="button"
                                        disabled={moveSet.isPending}
                                        onClick={() => putOn(jam)}
                                        aria-label={`Schedule for ${jam.name}, ${jamDate(jam.starts_on)}`}
                                        className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-body focus-visible:outline-2 focus-visible:outline-ink"
                                    >
                                        <span className="min-w-0">
                                            {jamDate(jam.starts_on)} · {jam.name}
                                        </span>
                                        <span className="flex-none font-semibold text-action-ink">Schedule</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )
                ) : undefined
            }
        />
    );
}
