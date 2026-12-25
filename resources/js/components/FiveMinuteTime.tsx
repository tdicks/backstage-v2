import { cn } from '@/lib/cn';

const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'));
const minutes = Array.from({ length: 12 }, (_, step) => String(step * 5).padStart(2, '0'));

/** "21:13" to the nearest five minutes, "21:15"; "23:58" becomes "00:00". Empty stays empty. */
export function roundToFiveMinutes(time: string): string {
    const [hour, minute] = time.split(':').map(Number);

    if (hour === undefined || minute === undefined || Number.isNaN(hour) || Number.isNaN(minute)) {
        return '';
    }

    const total = (Math.round((hour * 60 + minute) / 5) * 5) % (24 * 60);

    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * A time of day in five-minute steps (agreed 2026-12-25): an hour list and a minutes list of 00, 05,
 * 10… 55, so phones offer only those (a time box ignores steps on an iPhone). `value` is "HH:MM".
 */
export function FiveMinuteTime({
    label,
    value,
    onChange,
    selectClassName,
}: {
    label: string;
    value: string;
    onChange: (time: string) => void;
    selectClassName?: string;
}) {
    const [hour = '', minute = ''] = value === '' ? [] : value.split(':');
    const select = cn('min-h-10 rounded-[3px] px-2 tabular-nums', selectClassName);

    return (
        <span role="group" aria-label={label} className="inline-flex items-center gap-1">
            <select aria-label={`${label}, hour`} value={hour} onChange={(event) => onChange(`${event.target.value}:${minute || '00'}`)} className={select}>
                {hour === '' ? <option value="">--</option> : null}
                {hours.map((option) => (
                    <option key={option} value={option}>
                        {option}
                    </option>
                ))}
            </select>
            <span aria-hidden="true">:</span>
            <select aria-label={`${label}, minutes`} value={minute} onChange={(event) => onChange(`${hour || '00'}:${event.target.value}`)} className={select}>
                {minute === '' ? <option value="">--</option> : null}
                {minutes.map((option) => (
                    <option key={option} value={option}>
                        {option}
                    </option>
                ))}
            </select>
        </span>
    );
}
