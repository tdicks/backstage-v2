import { useEffect, useState } from 'react';
import { Switch } from '@/components/Switch';
import { filledButton, plainButton } from '@/components/buttons';
import { cn } from '@/lib/cn';
import { phoneState, type PhoneState } from './phone';
import { RowWords, rowList } from '@/components/Row';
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

    const say = (text: string) => <p className="text-body text-muted">{text}</p>;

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
                        <button type="button" onClick={off} className={cn(plainButton, '-ml-2')}>
                            Turn off on this phone
                        </button>
                    </div>
                </>
            ) : (
                <>
                    {say("Get a notification when someone asks for your part, asks you to play, or there's news about your jam.")}
                    <div>
                        <button type="button" onClick={on} className={filledButton}>
                            Turn on phone notifications
                        </button>
                    </div>
                </>
            )}
            {problem ? <p className="text-body text-problem">{problem}</p> : null}
        </div>
    );
}

/** You › Notifications: which groups go to your phone. Home always shows everything. */
export function NotificationSettingsView({ settings }: { settings: NotificationSettings }) {
    const setOnPhone = useSetOnPhone();

    return (
        <section className="paper flex flex-col gap-3 rounded-[4px] p-4" aria-label="Notifications">
            <div>
                <p className="text-body text-muted">Home always shows everything. Choose what also comes to your phone.</p>
            </div>
            <ul className={rowList}>
                {settings.groups.map((setting) => (
                    <li key={setting.group} className="flex min-h-12 items-center gap-3 py-2.5">
                        <RowWords title={setting.label} detail={setting.description} />
                        <Switch
                            isOn={setting.phone}
                            label={`${setting.label} on your phone`}
                            onToggle={() => setOnPhone.mutate({ group: setting.group, phone: !setting.phone })}
                        />
                    </li>
                ))}
            </ul>
            <ThisPhone publicKey={settings.pushPublicKey} />
        </section>
    );
}
