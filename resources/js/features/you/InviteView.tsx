import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { primaryButton } from '@/features/auth/AuthPage';
import type { Invite } from './account';

/** "until 4am tomorrow" or "until 4am", in the phone's own time. */
function until(expiresAt: string): string {
    const end = new Date(expiresAt);
    const time = end
        .toLocaleTimeString([], { hour: 'numeric', minute: end.getMinutes() === 0 ? undefined : '2-digit' })
        .replace(/\s/g, '')
        .toLowerCase();
    const isTomorrow = end.toDateString() !== new Date().toDateString();

    return `until ${time}${isTomorrow ? ' tomorrow' : ''}`;
}

/**
 * Tonight's invite: a QR code anyone can scan, and the same link to send. Everyone who joins with
 * it gets straight in and is linked to you.
 */
export function InviteView({ invite }: { invite: Invite }) {
    const [svg, setSvg] = useState<string | null>(null);
    const [said, setSaid] = useState<string | null>(null);

    useEffect(() => {
        let isCurrent = true;
        void QRCode.toString(invite.url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1f1b16', light: '#ffffff' } }).then((code) => {
            if (isCurrent) {
                setSvg(code);
            }
        });

        return () => {
            isCurrent = false;
        };
    }, [invite.url]);

    const share = async () => {
        setSaid(null);

        try {
            if (navigator.share) {
                await navigator.share({ title: 'Join Backstage', text: 'Join me on Backstage, the sign-up sheet for the jam.', url: invite.url });

                return;
            }

            await navigator.clipboard.writeText(invite.url);
            setSaid('Link copied. Paste it into a message.');
        } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) {
                setSaid(`Couldn't share it. The link is ${invite.url}`);
            }
        }
    };

    return (
        <div className="paper flex flex-col items-center gap-3 rounded-[4px] p-5 text-center">
            <h2 className="font-display text-xl font-bold">Invite someone</h2>
            <p className="text-sm text-muted">Let them scan this, or send them the link. They can join straight away and confirm their email later.</p>
            <div
                role="img"
                aria-label="QR code for your invite link"
                className="w-full max-w-60 rounded-lg bg-white p-3 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
                dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
            />
            <button type="button" onClick={() => void share()} className={`${primaryButton} w-full max-w-60`}>
                Share link
            </button>
            {said ? (
                <p role="status" className="text-sm break-all">
                    {said}
                </p>
            ) : null}
            <p className="text-xs text-muted">Works {until(invite.expires_at)}, for anyone you show it to.</p>
        </div>
    );
}
