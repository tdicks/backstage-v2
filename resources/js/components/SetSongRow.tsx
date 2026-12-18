import type { ReactNode } from 'react';

export type SetSongRowProps = {
    title: string;
    artist?: string;
    /** The song's slots: one note per part, or one note for all of a person's parts. */
    children: ReactNode;
    /** A line under the slots, e.g. the choices a tapped note opened. */
    below?: ReactNode;
};

/** One song in a set with its slots underneath. */
export function SetSongRow({ title, artist, children, below }: SetSongRowProps) {
    return (
        <li className="flex flex-col gap-2 border-b border-rule py-3 last:border-b-0">
            <div className="flex items-baseline gap-2">
                <h3 className="font-semibold">{title}</h3>
                {artist ? <span className="truncate text-sm text-muted">{artist}</span> : null}
            </div>
            <div className="flex flex-wrap gap-2">{children}</div>
            {below}
        </li>
    );
}
