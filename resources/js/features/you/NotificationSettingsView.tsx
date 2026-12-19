import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { LineButton } from '@/features/sheet/SetLines';
import { phoneState, type PhoneState } from './phone';
import { useSetOnPhone, useTurnOffPhone, useTurnOnPhone, type NotificationSettings } from './queries';

/** What this phone can do about notifications, and the one thing to tap. */
function ThisPhone({ publicKey }: { publicKey: string | null }) {
    const [state, setState] = useState<PhoneState | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const turnOn = useTurnOnPhone();
    const turnOff = useTurnOffPhone();

    useEffect(() => {
        void phoneState().then(setState);
    }, []);

    const on = () => {
        if (publicKey === null) {
            return;
        }

        setProblem(null);
        turnOn.mutate(publicKey, {
            onSuccess: async (isOn) => {
                setState(await phoneState());

                if (!isOn) {
                    setProblem("Notifications weren't allowed, so this phone won't get them.");
                }
            },
            onError: () => setProblem("Couldn't turn on notifications. Try again."),
        });
    };

    const off = () => turnOff.mutate(undefined, { onSettled: async () => setState(await phoneState()) });

    const say = (text: string) => <p className="text-sm text-muted">{text}</p>;

    return (
        <div className="flex flex-col gap-2 border-t border-rule pt-3">
            <h3 className="font-semibold">This phone</h3>
            {state === null ? null : publicKey === null ? (
                say("Phone notifications aren't set up on Backstage yet.")
            ) : state === 'unsupported' ? (
                say("This browser can't show notifications.")
            ) : state === 'needs-home-screen' ? (
                say('On iPhone and iPad, add Backstage to your Home Screen first: tap Share, then “Add to Home Screen”, then open Backstage from there.')
            ) : state === 'blocked' ? (
                say("Notifications are blocked for Backstage. Allow them in this phone's settings, then come back.")
            ) : state === 'on' ? (
                <>
                    {say('This phone gets notifications for the groups turned on below.')}
                    <div>
                        <LineButton onClick={off}>Turn off on this phone</LineButton>
                    </div>
                </>
            ) : (
                <>
                    {say("Get a notification when someone asks for your part, asks you to play, or there's news about your jam.")}
                    <div>
                        <LineButton tone="go" onClick={on}>
                            Turn on phone notifications
                        </LineButton>
                    </div>
                </>
            )}
            {problem ? <p className="text-sm text-problem">{problem}</p> : null}
        </div>
    );
}

/** You › Notifications: which groups go to your phone. Home always shows everything. */
export function NotificationSettingsView({ settings }: { settings: NotificationSettings }) {
    const setOnPhone = useSetOnPhone();

    return (
        <section className="paper flex flex-col gap-3 rounded-[4px] px-4 py-3" aria-labelledby="notifications">
            <div>
                <h2 id="notifications" className="font-display text-lg font-bold">
                    Notifications
                </h2>
                <p className="text-sm text-muted">Home always shows everything. Choose what also comes to your phone.</p>
            </div>
            <ul>
                {settings.groups.map((setting) => (
                    <li key={setting.group} className="flex items-center justify-between gap-3 border-t border-rule py-2.5 first:border-t-0">
                        <span className="min-w-0 text-sm">
                            <b>{setting.label}</b>
                            <span className="block text-xs text-muted">{setting.description}</span>
                        </span>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={setting.phone}
                            aria-label={`${setting.label} on your phone`}
                            onClick={() => setOnPhone.mutate({ group: setting.group, phone: !setting.phone })}
                            className={cn(
                                'inline-flex min-h-11 min-w-14 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] px-3 text-sm font-semibold',
                                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                                setting.phone ? 'border-ink bg-ink text-page' : 'border-muted/45 text-muted',
                            )}
                        >
                            {setting.phone ? 'On' : 'Off'}
                        </button>
                    </li>
                ))}
            </ul>
            <ThisPhone publicKey={settings.pushPublicKey} />
        </section>
    );
}
