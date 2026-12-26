import { ChevronRightIcon } from '@heroicons/react/20/solid';
import { Link } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import { cameFrom } from '@/components/BackLink';
import { PersonFace } from '@/components/PersonFace';
import { SwitchRow } from '@/components/OptionRows';
import { useUndo } from '@/components/UndoToast';
import { fieldError, otherProblem } from '@/features/auth/problems';
import type { Me } from '@/features/auth/queries';
import { cn } from '@/lib/cn';
import { usePutPhotoBack, useRemovePhoto, useUpdateAboutYou, useUploadPhoto } from './account';
import { WhatYouPlayView } from './WhatYouPlayView';

/** Kept short so cards stay short (agreed 2026-12-26). */
export const BIO_LENGTH = 300;

const word =
    'inline-flex min-h-9 cursor-pointer items-center self-start px-0.5 text-body font-semibold underline underline-offset-3 focus-within:outline-2 focus-within:outline-ink focus-visible:outline-2 focus-visible:outline-ink';

/**
 * You › About you (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHCwie6bJ2bzaBzBHnXFWX):
 * your photo, a few words about you, whether you show in People, and what you play. Everything saves
 * as you go: the photo when you pick it, the bio when you leave the box, the switch when you tap it.
 */
export function AboutYouView({ me }: { me: Me }) {
    return (
        <div className="flex flex-col gap-3">
            <div className="paper flex flex-col rounded-[4px] px-4 pb-1">
                <Photo me={me} />
                <Bio me={me} />
                <div className="border-t border-rule">
                    <ShowInPeople me={me} />
                </div>
            </div>
            <WhatYouPlayView me={me} />
            <Link
                to="/people/$personId"
                params={{ personId: me.person_id }}
                state={cameFrom('About you')}
                className="inline-flex min-h-11 items-center gap-0.5 self-start text-body font-semibold text-desk-action focus-visible:outline-2 focus-visible:outline-desk-ink"
            >
                See your card as others do
                <ChevronRightIcon className="size-5" aria-hidden="true" />
            </Link>
        </div>
    );
}

function Photo({ me }: { me: Me }) {
    const upload = useUploadPhoto();
    const remove = useRemovePhoto();
    const putBack = usePutPhotoBack();
    const { offerUndo } = useUndo();
    const inputId = useId();
    const [preview, setPreview] = useState<string | null>(null);

    useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

    const pick = (file: File | undefined) => {
        if (!file) {
            return;
        }

        // It shows at once while it saves (agreed 2026-12-26).
        setPreview(URL.createObjectURL(file));
        upload.mutate(file, { onSettled: () => setPreview(null) });
    };

    const shown = preview ?? me.photo_url;
    const problem = fieldError(upload.error, 'photo') ?? otherProblem(upload.error);

    return (
        <div className="flex items-center gap-4 py-4">
            <span className="relative flex-none">
                {shown ? (
                    <PersonFace name={me.name} photoUrl={shown} isYou className="size-24 text-title" />
                ) : (
                    // No photo yet: dashed amber, which always means "add something".
                    <label
                        htmlFor={inputId}
                        className="grid size-24 cursor-pointer place-items-center rounded-full border-2 border-dashed border-action bg-page text-title font-light text-action-ink"
                    >
                        <span aria-hidden="true">+</span>
                    </label>
                )}
                {upload.isPending ? (
                    <span className="absolute inset-0 grid place-items-center rounded-full bg-surface/60 text-tag font-bold text-ink">Saving…</span>
                ) : null}
            </span>
            <div className="flex min-w-0 flex-col">
                <label htmlFor={inputId} className={cn(word, 'text-action-ink decoration-action-ink/40')}>
                    {me.photo_url ? 'Change photo' : 'Add a photo'}
                </label>
                <input
                    id={inputId}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={upload.isPending}
                    onChange={(event) => {
                        pick(event.target.files?.[0]);
                        event.target.value = '';
                    }}
                />
                {me.photo_url && !upload.isPending ? (
                    <button
                        type="button"
                        className={cn(word, 'text-muted decoration-muted/40')}
                        onClick={() =>
                            remove.mutate(undefined, {
                                onSuccess: () => offerUndo({ message: 'Photo removed', onUndo: () => putBack.mutate() }),
                            })
                        }
                    >
                        Remove photo
                    </button>
                ) : null}
                {!me.photo_url && !upload.isPending ? <span className="text-detail text-muted">Until then, your initials</span> : null}
                {problem ? (
                    <p role="alert" className="mt-1 text-detail text-problem-ink">
                        {problem}
                    </p>
                ) : null}
            </div>
        </div>
    );
}

function Bio({ me }: { me: Me }) {
    const update = useUpdateAboutYou();
    const [bio, setBio] = useState(me.bio ?? '');
    const saved = useRef(me.bio ?? '');
    const id = useId();

    const save = () => {
        if (bio.trim() === saved.current) {
            return;
        }

        update.mutate({ bio }, { onSuccess: (updated) => (saved.current = updated.bio ?? '') });
    };

    const problem = fieldError(update.error, 'bio') ?? otherProblem(update.error);

    return (
        <div className="border-t border-rule py-3">
            <label htmlFor={id} className="block text-body font-bold">
                A few words about you
            </label>
            <p className="mb-2 text-detail text-muted">Bands you're in, what you like to play. Everyone in Backstage can see it.</p>
            <textarea
                id={id}
                name="bio"
                value={bio}
                maxLength={BIO_LENGTH}
                rows={3}
                onChange={(event) => setBio(event.target.value)}
                onBlur={save}
                className="block w-full resize-y rounded-[4px] border-[1.5px] border-line bg-white px-3 py-2 text-input text-ink focus-visible:border-ink focus-visible:outline-2 focus-visible:outline-ink/15"
            />
            <p className="mt-1.5 flex justify-between gap-3 text-detail">
                <span role="status" className="font-semibold">
                    {problem ? (
                        <span className="text-problem-ink">{problem}</span>
                    ) : update.isPending ? (
                        <span className="text-muted">Saving…</span>
                    ) : update.isSuccess && bio.trim() === saved.current ? (
                        <span className="text-others-ink">✓ Saved</span>
                    ) : null}
                </span>
                <span className="text-muted tabular-nums">
                    {bio.length} / {BIO_LENGTH}
                </span>
            </p>
        </div>
    );
}

function ShowInPeople({ me }: { me: Me }) {
    const update = useUpdateAboutYou();
    const isOn = update.isPending ? (update.variables.show_in_people ?? me.show_in_people) : me.show_in_people;

    return (
        <SwitchRow
            label="Show me in People"
            detail={isOn ? 'Anyone in Backstage can find you there' : 'Your name still shows on sheets and sets'}
            isOn={isOn}
            onToggle={() => update.mutate({ show_in_people: !isOn })}
        />
    );
}
