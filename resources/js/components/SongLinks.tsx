import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function MicIcon() {
    return (
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
        </svg>
    );
}

/**
 * A guitar that turns into drums and back, for tab. Holds still on the guitar for anyone who'd rather
 * no motion. `behind` is the colour it sits on, for the cut-outs.
 */
export function TabIcon({ behind }: { behind: string }) {
    return (
        <span className="relative size-5 shrink-0" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="tab-turn-a absolute inset-0 size-5" fill="none" stroke="currentColor" strokeLinecap="round">
                <g fill="currentColor" stroke="none">
                    <circle cx="8.3" cy="15.7" r="5" />
                    <circle cx="12.3" cy="11.7" r="3.4" />
                </g>
                <circle cx="9.4" cy="14.6" r="1.5" fill={behind} stroke="none" />
                <path d="M11.5 12.5 19.5 4.5" strokeWidth="2.2" />
                <path d="m18.4 2.6 3 3" strokeWidth="3" />
                <path d="m6 18 2-2" stroke={behind} strokeWidth="1.4" />
            </svg>
            <svg viewBox="0 0 24 24" className="tab-turn-b absolute inset-0 size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <ellipse cx="12" cy="12.5" rx="8" ry="3" />
                <path d="M4 12.5v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5" />
                <path d="m6.5 3 5 8.5M17.5 3l-5 8.5" />
            </svg>
        </span>
    );
}

export function PlayIcon() {
    return (
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M10 8.5v7l5.5-3.5z" fill="currentColor" />
        </svg>
    );
}

type SongLinksProps = {
    song: { title: string; lyrics_url: string; tab_url: string; play_url: string };
    /** paper: on a sheet or song page; live: in the Now strip. */
    tone?: 'paper' | 'live';
    /** Anything after the links on the same row, such as the song's ✕ Close. */
    children?: ReactNode;
};

// On paper the links are plain words with icons, a step quieter than the parts (agreed 2026-12-22,
// https://claude.ai/artifact/C51aFDj9dk4sJXhM6GyWnV). In the Now strip they stay boxed: on the night
// they're the main thing there.
const linkClass = {
    paper: 'min-h-11 text-action-ink focus-visible:outline-ink',
    live: 'min-h-10 rounded-[3px] border-[1.5px] border-live-ink/45 px-2.5 text-live-ink focus-visible:outline-live-ink',
};

/**
 * Lyrics · Tab · Play for a song, each opening in a new tab. The same row wherever a song opens: on a
 * sheet, a Sets card, a planned set, the song's page and the Now strip (agreed 2026-12-21, mock-up
 * https://claude.ai/artifact/3AE3Rfk4nYoRuDMgEMAtJS).
 */
export function SongLinks({ song, tone = 'paper', children }: SongLinksProps) {
    const links = [
        { name: 'Lyrics', href: song.lyrics_url, icon: <MicIcon /> },
        { name: 'Tab', href: song.tab_url, icon: <TabIcon behind={tone === 'live' ? 'var(--color-live)' : 'var(--color-surface)'} /> },
        { name: 'Play', href: song.play_url, icon: <PlayIcon /> },
    ];

    return (
        <div className={cn('flex w-full flex-wrap items-center', tone === 'paper' ? 'gap-x-5' : 'gap-2')}>
            {links.map((link) => (
                <a
                    key={link.name}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${link.name} for ${song.title}`}
                    className={cn(
                        'inline-flex items-center gap-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2',
                        linkClass[tone],
                    )}
                >
                    {link.icon}
                    {link.name}
                </a>
            ))}
            {children}
        </div>
    );
}
