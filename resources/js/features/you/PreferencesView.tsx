import { useState } from 'react';
import { RowWords } from '@/components/Row';
import { Switch } from '@/components/Switch';
import { plainButton } from '@/components/buttons';
import type { Me } from '@/features/auth/queries';
import { useSetTips, useTipsAgain } from '@/features/tips/queries';
import { useSetSuggestions } from './queries';
import { cn } from '@/lib/cn';

/**
 * You › Preferences (agreed 2026-12-29): each person's own settings. Tips, and suggestions from
 * what you've played (agreed 2026-12-30); the Lyrics and Tab sites join it later. Saves on change.
 */
export function PreferencesView({ me }: { me: Me }) {
    const setTips = useSetTips();
    const tipsAgain = useTipsAgain();
    const [isShowingAgain, setIsShowingAgain] = useState(false);
    const isOn = me.tips === true;
    const setSuggestions = useSetSuggestions();

    return (
        <section aria-label="Preferences" className="paper flex flex-col rounded-[4px] px-4 py-2">
            <div className="flex items-center justify-between gap-3">
                <RowWords title="Tips" detail="A short note the first time you open each of the main pages." />
                <Switch
                    isOn={isOn}
                    label="Tips"
                    onToggle={() => {
                        setIsShowingAgain(false);
                        setTips.mutate(!isOn);
                    }}
                />
            </div>
            {isOn ? (
                <div className="flex flex-wrap items-center gap-x-3">
                    <button
                        type="button"
                        onClick={() => tipsAgain.mutate(undefined, { onSuccess: () => setIsShowingAgain(true) })}
                        className={cn(plainButton, '-ml-2 underline decoration-muted/45 underline-offset-[3px]')}
                    >
                        Show all tips again
                    </button>
                    {isShowingAgain ? <span className="text-detail text-muted">Each page will show its tips again.</span> : null}
                </div>
            ) : null}
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-rule pt-2">
                <RowWords
                    title="Suggestions from what you’ve played"
                    detail="Parts you could play puts first the songs you know or have played, and says why. Off, it lists the parts you play, soonest jam first, using nothing else about you."
                />
                <Switch isOn={me.suggestions} label="Suggestions from what you’ve played" onToggle={() => setSuggestions.mutate(!me.suggestions)} />
            </div>
        </section>
    );
}
