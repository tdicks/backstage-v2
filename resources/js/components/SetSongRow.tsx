import type { ReactNode } from 'react';

export type SetSongRowProps = {
    title: string;
    artist?: string;
    /** The song's slots, one per part. */
    children: ReactNode;
};

/** One song in a set with its slots underneath. */
export function SetSongRow({ title, artist, children }: SetSongRowProps) {
    return (
        <li className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0">
            <div className="flex items-baseline gap-2">
                <h3 className="font-semibold">{title}</h3>
                {artist ? <span className="truncate text-sm text-muted">{artist}</span> : null}
            </div>
            <div className="flex flex-wrap gap-2">{children}</div>
        </li>
    );
}
