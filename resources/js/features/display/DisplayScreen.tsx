import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ApiError } from '@/lib/api/client';
import { dayWordTitle } from '@/lib/dates';
import { Fit } from './Fit';
import { barAt, clockTime, Swap, useMovingRows, useNow, type Bar } from './motion';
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
            <JamScreen jam={data.jam} />
        </Canvas>
    );
}

/** A jam's day, before or during: the screen, with the last orders strip along the bottom when it's due. */
function JamScreen({ jam }: { jam: ScreenJam }) {
    const now = useNow();
    const bar = barAt(jam.last_orders, now);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div style={{ flex: 1, minHeight: 0 }}>
                {jam.status === 'in_session' ? <Live jam={jam} now={now} isShort={bar !== null} /> : <Tonight jam={jam} now={now} isShort={bar !== null} />}
            </div>
            {bar ? <LastOrders bar={bar} /> : null}
        </div>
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

/** Before the host starts the jam: the running order from the top, with a large QR code to sign up. */
function Tonight({ jam, now, isShort }: { jam: ScreenJam; now: Date; isShort: boolean }) {
    const rows = useMovingRows(jam.sets, (set) => String(set.id));

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: isShort ? '40px 52px 20px' : '40px 52px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 22, color: colour.muted }}>
                <span style={{ color: colour.ink, fontWeight: 600 }}>{jam.name}</span>
                {jam.venue ? <span>· {jam.venue}</span> : null}
                <span style={{ flex: 1 }} />
                {jam.start_time ? <span>Starts {jam.start_time.slice(0, 5)}</span> : null}
                <Clock now={now} />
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
                    <div style={{ ...label, color: colour.muted }}>{dayWordTitle(jam.day_word)}</div>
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
            <div style={{ marginTop: 14, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                <Fit
                    label="Running order"
                    more={moreSets}
                    rows={rows.map(({ key, item: set, motion }) => ({
                        key,
                        node: (
                            <div
                                className={motionClass(motion)}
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
                                <b style={{ ...display, fontSize: 30, ...oneLine }}>{set.name}</b>
                                <span style={{ fontSize: 22, ...oneLine }}>
                                    {set.people.join(' · ')}
                                    {set.open ? (
                                        <span style={{ color: colour.amber }}>
                                            {set.people.length > 0 ? ' · ' : ''}
                                            {set.open}
                                        </span>
                                    ) : null}
                                </span>
                            </div>
                        ),
                    }))}
                />
            </div>
        </div>
    );
}

type Stage = NonNullable<ScreenJam['stage']>;

/**
 * While the jam is live: the song on now and who's playing it (or the set up next) across the top,
 * then the running order after it on the left and Can you jump on? on the right, so the screen
 * reads the same way all night (agreed 2026-12-26).
 */
function Live({ jam, now, isShort }: { jam: ScreenJam; now: Date; isShort: boolean }) {
    const stage = jam.stage;
    const rows = useMovingRows(jam.sets, (set) => String(set.id));
    const jumpOn = useMovingRows(jam.jump_on, (song) => `${song.song}|${song.set}|${song.parts}`);
    const nextId = stage?.kind !== 'next' ? jam.sets[0]?.id : undefined;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: isShort ? '40px 52px 20px' : '40px 52px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 22, color: colour.muted }}>
                <span
                    aria-hidden="true"
                    style={{ width: 16, height: 16, borderRadius: '50%', background: colour.air, boxShadow: '0 0 0 6px rgba(240,82,82,.25)' }}
                />
                <b style={{ color: colour.ink, fontWeight: 600 }}>On now</b>
                <span>· {jam.name}</span>
                <span style={{ flex: 1 }} />
                {stage?.progress ? <span>{stage.progress}</span> : null}
                <Clock now={now} />
            </div>
            <div style={{ marginTop: 18, paddingBottom: 18, borderBottom: `2px solid ${colour.rule}` }}>
                <Swap id={stage === null ? 'none' : `${stage.kind}:${stage.label}:${stage.title}`}>
                    <Band stage={stage} day={jam.day_word} />
                </Swap>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 430px', gap: 36, flex: 1, minHeight: 0, marginTop: 14 }}>
                <div style={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                    {jam.sets.length === 0 ? <p style={{ fontSize: 22, color: colour.muted, marginTop: 8 }}>No more sets after this.</p> : null}
                    <Fit
                        label="Running order"
                        more={moreSets}
                        bleed={16}
                        rows={rows.map(({ key, item: set, motion }) => {
                            const isNext = motion !== 'out' && set.id === nextId;

                            return {
                                key,
                                node: (
                                    <div
                                        className={motionClass(motion)}
                                        style={{
                                            display: 'grid',
                                            gridTemplateColumns: '34px 210px 1fr',
                                            alignItems: 'baseline',
                                            gap: 18,
                                            padding: isNext ? '12px 16px' : '7px 0',
                                            margin: isNext ? '0 -16px' : 0,
                                            borderRadius: isNext ? 4 : 0,
                                            background: isNext ? 'rgba(255,226,122,.08)' : 'transparent',
                                            borderBottom: isNext ? 0 : `1px solid ${colour.rule}`,
                                        }}
                                    >
                                        <i style={{ fontStyle: 'normal', fontSize: 22, color: colour.muted }}>{set.place}</i>
                                        <b style={{ ...display, fontSize: isNext ? 30 : 26, ...oneLine }}>{set.name}</b>
                                        <span style={{ fontSize: 19, ...oneLine }}>{set.people.join(' · ')}</span>
                                    </div>
                                ),
                            };
                        })}
                    />
                </div>
                <section
                    aria-label="Can you jump on?"
                    style={{ borderLeft: `2px solid ${colour.rule}`, paddingLeft: 30, display: 'flex', flexDirection: 'column', minHeight: 0 }}
                >
                    <h2 style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: colour.amber }}>
                        Can you jump on?
                    </h2>
                    {jam.jump_on.length === 0 ? <p style={{ fontSize: 21, color: colour.muted, marginTop: 10 }}>Every song coming up has its parts.</p> : null}
                    <Fit
                        rows={jumpOn.map(({ key, item: song, motion }, index) => ({
                            key,
                            node: (
                                <div
                                    className={motionClass(motion)}
                                    style={{ padding: '6px 0', borderBottom: index < jumpOn.length - 1 ? `1px solid ${colour.rule}` : 0 }}
                                >
                                    <div style={{ ...display, fontSize: 25, color: colour.amber, lineHeight: 1.1 }}>{song.parts}</div>
                                    <div style={{ fontSize: 19, marginTop: 2, ...oneLine }}>
                                        {song.song}
                                        <span style={{ color: colour.muted, fontSize: 16, marginLeft: 8 }}>
                                            {[song.set, song.when].filter(Boolean).join(' · ')}
                                        </span>
                                    </div>
                                </div>
                            ),
                        }))}
                    />
                    <div style={{ flex: 'none', paddingTop: 8, display: 'flex', alignItems: 'center', gap: 14, fontSize: 17, color: colour.muted }}>
                        <img src={jam.sign_up_qr} alt="QR code for this jam" style={{ width: 72, height: 72, borderRadius: 4, background: '#fff' }} />
                        <span>
                            Scan to sign up,
                            <br />
                            or tell the host
                        </span>
                    </div>
                </section>
            </div>
        </div>
    );
}

/** The band across the top (its rule drawn by Live, so only the words move): the song on now with who's on each part, a free jam, or the set up next. */
function Band({ stage, day }: { stage: Stage | null; day: ScreenJam['day_word'] }) {
    if (stage === null) {
        return (
            <div>
                <div style={{ ...label, color: colour.muted }}>{dayWordTitle(day)}</div>
                <h1 style={{ ...display, fontSize: 60, lineHeight: 1, marginTop: 8 }}>Every set has played</h1>
            </div>
        );
    }

    if (stage.kind === 'song') {
        return (
            <div style={{ minWidth: 0 }}>
                <div style={{ ...label, color: colour.air, ...oneLine }}>{stage.label}</div>
                <Title text={stage.title} />
                {stage.artist ? <div style={{ fontSize: 22, color: colour.muted, marginTop: 6, ...oneLine }}>{stage.artist}</div> : null}
                <div
                    style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: stage.crew.length > 5 ? '6px 22px' : '6px 30px',
                        fontSize: stage.crew.length > 5 ? 21 : 24,
                        marginTop: 14,
                    }}
                >
                    {stage.crew.map((member, index) => (
                        <span key={`${member.part}-${index}`} style={{ whiteSpace: 'nowrap' }}>
                            <small
                                style={{
                                    fontSize: 14,
                                    fontWeight: 700,
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    color: colour.muted,
                                    marginRight: 8,
                                }}
                            >
                                {member.part}
                            </small>
                            {member.name ?? <span style={{ color: colour.amber }}>open</span>}
                        </span>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div>
            <div style={{ ...label, color: stage.kind === 'next' ? colour.amber : colour.air }}>{stage.label}</div>
            <Title text={stage.title} />
            {stage.people.length > 0 ? <div style={{ fontSize: 30, marginTop: 10, ...oneLine }}>{stage.people.join(' · ')}</div> : null}
        </div>
    );
}

const oneLine: CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };

/**
 * A song or set name on one line, however long: smaller as it gets longer, with a trailing
 * "(Main Version - Explicit)" or "[Live]" muted and smaller, so the name itself reads first.
 */
function Title({ text }: { text: string }) {
    const { name, extra } = splitTitle(text);
    const size = titleSize(name);

    return (
        <h1 title={text} style={{ ...display, fontSize: size, lineHeight: 1.1, marginTop: 8, ...oneLine }}>
            {name}
            {extra ? <span style={{ fontSize: Math.round(size * 0.55), color: colour.muted, marginLeft: 14, fontWeight: 500 }}>{extra}</span> : null}
        </h1>
    );
}

export function splitTitle(text: string): { name: string; extra: string | null } {
    const match = /^(.+?)\s*([([][^)\]]*[)\]])\s*$/.exec(text);

    return match?.[1] && match[2] ? { name: match[1], extra: match[2] } : { name: text, extra: null };
}

export function titleSize(name: string): number {
    return name.length <= 24 ? 60 : name.length <= 34 ? 50 : name.length <= 46 ? 42 : 36;
}

/** The laptop's own time, top right on every jam screen, so the host can see the cut-off coming. */
function Clock({ now }: { now: Date }) {
    const time = clockTime(now);

    return (
        <span
            aria-label="Time now"
            style={{
                color: colour.ink,
                fontWeight: 600,
                fontSize: 26,
                fontVariantNumeric: 'tabular-nums',
                paddingLeft: 18,
                marginLeft: 4,
                borderLeft: `2px solid ${colour.rule}`,
            }}
        >
            {time}
        </span>
    );
}

/**
 * Along the bottom: amber, counting down, from 15 minutes before last orders; then a quiet
 * "Bar closed" until the jam ends (agreed 2026-12-26). It slides up when it arrives.
 */
function LastOrders({ bar }: { bar: Bar }) {
    if (bar.kind === 'closed') {
        return (
            <div
                key="closed"
                role="status"
                className="display-bar-in"
                style={{
                    height: 64,
                    flex: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 52px',
                    background: '#1c2a3f',
                    color: colour.muted,
                    fontSize: 24,
                }}
            >
                <b style={{ ...display, fontSize: 30, color: colour.ink }}>Bar closed</b>
            </div>
        );
    }

    return (
        <div
            key="soon"
            role="status"
            className="display-bar-in"
            style={{
                height: 72,
                flex: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: 22,
                padding: '0 52px',
                background: colour.amber,
                color: '#1f2937',
                fontSize: 28,
            }}
        >
            <b style={{ ...display, fontSize: 34 }}>Last orders at the bar</b>
            <span>at {bar.time}</span>
            <span style={{ flex: 1 }} />
            <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {bar.minutes} {bar.minutes === 1 ? 'minute' : 'minutes'}
            </span>
        </div>
    );
}

function moreSets(hidden: number): ReactNode {
    return (
        <p style={{ fontSize: 20, color: colour.muted, marginTop: 8 }}>
            + {hidden} more {hidden === 1 ? 'set' : 'sets'}
        </p>
    );
}

function motionClass(motion: 'still' | 'in' | 'out'): string | undefined {
    return motion === 'out' ? 'display-row-out' : motion === 'in' ? 'display-in' : undefined;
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

/** The canvas: at least 1280×720, scaled to the window and filling it. */
function Canvas({ children }: { children: ReactNode }) {
    const [size, setSize] = useState(() => fit());

    useEffect(() => {
        const onResize = () => setSize(fit());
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
                    width: size.width,
                    height: size.height,
                    transform: `translate(-50%, -50%) scale(${size.scale})`,
                    fontFamily: 'var(--font-sans)',
                }}
            >
                {children}
            </div>
        </main>
    );
}

/**
 * Scaled so 1280×720 always fits, then stretched to fill the rest of the window, so a wide or tall
 * screen has no bars at the sides and the last orders strip runs edge to edge.
 */
function fit(): { scale: number; width: number; height: number } {
    const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);

    return { scale, width: window.innerWidth / scale, height: window.innerHeight / scale };
}
