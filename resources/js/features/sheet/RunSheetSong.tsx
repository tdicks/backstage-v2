import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { useState, type ReactNode } from 'react';
import { useUndo } from '@/components/UndoToast';
import { cn } from '@/lib/cn';
import { SongOnSheet, type OpenLine } from './JamSheetView';
import { useSignUp, useTakeNameOff, useUndoUnlessChanged, type JamSheet, type SheetSet, type SheetSlot, type SheetSong } from './queries';
import { goingWord } from './tonight';

/**
 * A song in a set on the run sheet (agreed 2026-12-27, mock-up
 * https://claude.ai/artifact/2LdmcJMAfc3CB3XAToSw8v). For anyone who can change the set, the title
 * has a ⌄ that unfolds the sheet's own song in place: its parts (tap one to choose who plays),
 * Lyrics · Tab · Play, "+ Add a part" and "− Remove a part", as on the sheet. Otherwise `summary`
 * (who's on, in words) shows under the title.
 */
export function RunSheetSong({
    sheet,
    set,
    song,
    summary,
    extras,
    isFaded = false,
}: {
    sheet: JamSheet;
    set: SheetSet;
    song: SheetSong;
    summary?: ReactNode;
    /** Beside the title: the time it was played, NOW. */
    extras?: ReactNode;
    isFaded?: boolean;
}) {
    const [isUnfolded, setIsUnfolded] = useState(false);
    const canChange = set.abilities.manage;
    const title = (
        <>
            <b className="font-semibold">{song.title}</b>
            {song.is_skipped && song.played_at === null ? <span className="ml-2 text-tag text-action-ink">Skipped</span> : null}
            {extras}
        </>
    );

    if (!canChange) {
        return (
            <>
                <p className={cn('text-body', isFaded && 'opacity-70')}>{title}</p>
                {summary}
            </>
        );
    }

    return (
        <>
            <button
                type="button"
                aria-expanded={isUnfolded}
                aria-label={`${song.title}: parts`}
                onClick={() => setIsUnfolded(!isUnfolded)}
                className="flex min-h-10 w-full items-center gap-2 text-left text-body focus-visible:outline-2 focus-visible:outline-ink"
            >
                <span className={cn('min-w-0 flex-1', isFaded && 'opacity-70')}>{title}</span>
                <ChevronDownIcon
                    className={cn('size-5 flex-none opacity-75 transition-transform motion-reduce:transition-none', isUnfolded && 'rotate-180')}
                    aria-hidden="true"
                />
            </button>
            {isUnfolded ? <SongParts sheet={sheet} set={set} song={song} /> : summary}
        </>
    );
}

/** The sheet's song, without its title: parts, links and the tools for whoever runs the set. */
function SongParts({ sheet, set, song }: { sheet: JamSheet; set: SheetSet; song: SheetSong }) {
    const [open, setOpen] = useState<OpenLine | null>(null);
    const { offerUndo, tell } = useUndo();
    const signUp = useSignUp(sheet.id, tell);
    const takeNameOff = useTakeNameOff(sheet.id, tell);
    const unlessChanged = useUndoUnlessChanged(sheet.id, tell);

    const takeOff = (slot: SheetSlot) => {
        takeNameOff.mutate({ slotId: slot.id });
        setOpen(null);
        offerUndo({
            message: `Removed you from ${slot.part.name.toLowerCase()} on ${song.title}`,
            onUndo: unlessChanged(slot.id, null, () => signUp.mutate({ slotId: slot.id })),
        });
    };

    return (
        <ul className="pb-1">
            <SongOnSheet
                jamId={sheet.id}
                set={set}
                song={song}
                open={open}
                onOpen={setOpen}
                onSignUp={(slot) => signUp.mutate({ slotId: slot.id })}
                onTakeOff={takeOff}
                isNow={sheet.tonight?.now?.set_song_id === song.id}
                isLive={sheet.status === 'in_session'}
                goingWord={goingWord(sheet)}
                isTitleHidden
            />
        </ul>
    );
}
