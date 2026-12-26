import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ApiError } from '@/lib/api/client';
import { screenQueryOptions, type ScreenJam } from './queries';

/**
 * The display by the stage (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHMYqMqL2wbwpBdNf1a4vH).
 * It's read from across the room and has nothing to tap, so it's drawn on a fixed 1280×720 canvas
 * scaled to the screen, in sizes of its own rather than the app's six text styles.
 */
const WIDTH = 1280;
const HEIGHT = 720;
const colour = { navy: '#13233a', rule: '#2c3c55', ink: '#eef2f8', muted: '#aab6c6', air: '#f05252', amber: '#ffe27a' };
const display: CSSProperties = { fontFamily: 'var(--font-display)', fontWeight: 600 };
const label: CSSProperties = { fontSize: 20, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase' };
/** Lines of the running order that fit under the band, before "+ N more sets". */
const ROWS = 6;

export function DisplayScreen({ code }: { code: string }) {
    const { data, error } = useQuery(screenQueryOptions(code));

    if (error instanceof ApiError && error.status === 404) {
        return (
            <Canvas>
                <Middle>
                    <p style={{ ...display, fontSize: 64 }}>This display has moved</p>
                    <p style={{ fontSize: 30, color: colour.muted, marginTop: 18 }}>Ask an admin for the new link.</p>
                </Middle>
            </Canvas>
        );
    }

    if (data === undefined) {
        return <Canvas>{null}</Canvas>;
    }

    if (data.jam === null) {
        return (
            <Canvas>
                <Resting logoUrl={data.logo_url} />
            </Canvas>
        );
    }

    if (data.jam.status === 'finished') {
        return (
            <Canvas>
                <Middle>
                    {data.logo_url ? <img src={data.logo_url} alt="" style={{ width: 220, height: 220, objectFit: 'contain', marginBottom: 40 }} /> : null}
                    <p style={{ ...display, fontSize: 96 }}>Thanks for playing</p>
                    <p style={{ fontSize: 30, color: colour.muted, marginTop: 18 }}>{data.jam.name}</p>
                </Middle>
            </Canvas>
        );
    }

    return (
        <Canvas>
            <Tonight jam={data.jam} />
        </Canvas>
    );
}

/** Just the logo, large, or "Backstage" when there isn't one (agreed 2026-12-26). */
function Resting({ logoUrl }: { logoUrl: string | null }) {
    return (
        <Middle>
            {logoUrl ? (
                <img src={logoUrl} alt="Logo" style={{ maxWidth: 560, maxHeight: 520, objectFit: 'contain' }} />
            ) : (
                <p style={{ ...display, fontSize: 120 }}>Backstage</p>
            )}
        </Middle>
    );
}

/** Before the first set: the running order from the top, with a large QR code to sign up. */
function Tonight({ jam }: { jam: ScreenJam }) {
    const shown = jam.sets.slice(0, ROWS);
    const more = jam.sets.length - shown.length;
    const isLive = jam.status === 'in_session';

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '40px 52px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 22, color: colour.muted }}>
                {isLive ? (
                    <span
                        aria-hidden="true"
                        style={{ width: 16, height: 16, borderRadius: '50%', background: colour.air, boxShadow: '0 0 0 6px rgba(240,82,82,.25)' }}
                    />
                ) : null}
                {isLive ? <b style={{ color: colour.ink, fontWeight: 600 }}>On now</b> : null}
                <span style={isLive ? undefined : { color: colour.ink, fontWeight: 600 }}>{isLive ? `· ${jam.name}` : jam.name}</span>
                {jam.venue ? <span>· {jam.venue}</span> : null}
                <span style={{ flex: 1 }} />
                {!isLive && jam.start_time ? <span>Starts {jam.start_time.slice(0, 5)}</span> : null}
            </div>
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto',
                    alignItems: 'end',
                    gap: 40,
                    marginTop: 18,
                    paddingBottom: 18,
                    borderBottom: `2px solid ${colour.rule}`,
                }}
            >
                <div>
                    <div style={{ ...label, color: colour.muted }}>Tonight</div>
                    <h1 style={{ ...display, fontSize: 60, lineHeight: 1, marginTop: 8 }}>{setsInWords(jam.sets.length)}</h1>
                    <div style={{ fontSize: 22, color: colour.muted, marginTop: 8 }}>
                        {jam.open_parts > 0 ? (
                            <span style={{ color: colour.amber }}>
                                {jam.open_parts} {jam.open_parts === 1 ? 'part' : 'parts'} still open
                            </span>
                        ) : (
                            <span>Every part taken</span>
                        )}{' '}
                        · scan to sign up or see your parts
                    </div>
                </div>
                <img src={jam.sign_up_qr} alt="QR code for this jam" style={{ width: 130, height: 130, borderRadius: 4, background: '#fff' }} />
            </div>
            <ol aria-label="Running order" style={{ marginTop: 14, flex: 1, minHeight: 0, listStyle: 'none', padding: 0 }}>
                {shown.map((set) => (
                    <li
                        key={set.id}
                        style={{
                            display: 'grid',
                            gridTemplateColumns: '44px 330px 1fr',
                            alignItems: 'baseline',
                            gap: 18,
                            padding: '7px 0',
                            borderBottom: `1px solid ${colour.rule}`,
                        }}
                    >
                        <i style={{ fontStyle: 'normal', fontSize: 22, color: colour.muted }}>{set.place}</i>
                        <b style={{ ...display, fontSize: 30, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{set.name}</b>
                        <span style={{ fontSize: 22, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {set.people.join(' · ')}
                            {set.open ? (
                                <span style={{ color: colour.amber }}>
                                    {set.people.length > 0 ? ' · ' : ''}
                                    {set.open}
                                </span>
                            ) : null}
                        </span>
                    </li>
                ))}
            </ol>
            {more > 0 ? (
                <p style={{ fontSize: 20, color: colour.muted, marginTop: 8 }}>
                    + {more} more {more === 1 ? 'set' : 'sets'}
                </p>
            ) : null}
        </div>
    );
}

function setsInWords(count: number): string {
    return count === 1 ? '1 set' : `${count} sets`;
}

function Middle({ children }: { children: ReactNode }) {
    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
            {children}
        </div>
    );
}

/** The 1280×720 canvas, scaled to fit the window and centred on navy. */
function Canvas({ children }: { children: ReactNode }) {
    const [scale, setScale] = useState(() => fit());

    useEffect(() => {
        const onResize = () => setScale(fit());
        window.addEventListener('resize', onResize);

        return () => window.removeEventListener('resize', onResize);
    }, []);

    return (
        <main style={{ position: 'fixed', inset: 0, background: colour.navy, color: colour.ink, overflow: 'hidden', cursor: 'none' }}>
            <div
                style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: WIDTH,
                    height: HEIGHT,
                    transform: `translate(-50%, -50%) scale(${scale})`,
                    fontFamily: 'var(--font-sans)',
                }}
            >
                {children}
            </div>
        </main>
    );
}

function fit(): number {
    return Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
}
