<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Jam;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class JamCalendarController extends Controller
{
    /** How long a jam is assumed to run, for the calendar entry. */
    private const HOURS = 3;

    /**
     * The jam as a calendar file (.ics), for "Calendar" in the jam's details. A jam with no start
     * time is an all-day entry. Nothing about who's going is in it.
     */
    public function __invoke(Jam $jam): Response
    {
        Gate::authorize('view', $jam);
        $jam->loadMissing('venue');

        $timezone = (string) config('app.jam_timezone');
        $time = $jam->startTimeForPeople();
        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Backstage//Jams//EN',
            'CALSCALE:GREGORIAN',
            'BEGIN:VEVENT',
            'UID:jam-'.$jam->id.'@'.parse_url((string) config('app.url'), PHP_URL_HOST),
            'DTSTAMP:'.now()->utc()->format('Ymd\THis\Z'),
        ];

        if ($time === null) {
            $day = CarbonImmutable::parse($jam->starts_on->toDateString());
            $lines[] = 'DTSTART;VALUE=DATE:'.$day->format('Ymd');
            $lines[] = 'DTEND;VALUE=DATE:'.$day->addDay()->format('Ymd');
        } else {
            $start = CarbonImmutable::parse($jam->starts_on->toDateString().' '.$time, $timezone)->utc();
            $lines[] = 'DTSTART:'.$start->format('Ymd\THis\Z');
            $end = $jam->endTimeForPeople();
            $ends = $end === null ? $start->addHours(self::HOURS) : CarbonImmutable::parse($jam->starts_on->toDateString().' '.$end, $timezone)->utc();
            // An end earlier than the start is the next morning.
            $lines[] = 'DTEND:'.($ends->lessThanOrEqualTo($start) ? $ends->addDay() : $ends)->format('Ymd\THis\Z');
        }

        $lines[] = 'SUMMARY:'.$this->escape($jam->name);

        if ($jam->venue !== null) {
            $lines[] = 'LOCATION:'.$this->escape(trim($jam->venue->name.', '.($jam->venue->address ?? ''), ', '));
        }

        $url = rtrim((string) config('app.url'), '/').'/jams/'.$jam->id;
        $lines[] = 'DESCRIPTION:'.$this->escape(trim(($jam->description ?? '')."\n\n".$url));
        $lines[] = 'URL:'.$url;
        $lines[] = 'END:VEVENT';
        $lines[] = 'END:VCALENDAR';

        return response(implode("\r\n", array_map($this->fold(...), $lines))."\r\n", 200, [
            'Content-Type' => 'text/calendar; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="'.str($jam->name)->slug()->append('.ics').'"',
        ]);
    }

    /** A long line split as calendar files expect: at most 75 bytes, carried on with a leading space. */
    private function fold(string $line): string
    {
        $parts = [];

        while (strlen($line) > 75) {
            $cut = mb_strcut($line, 0, 74);
            $parts[] = $cut;
            $line = ' '.substr($line, strlen($cut));
        }

        $parts[] = $line;

        return implode("\r\n", $parts);
    }

    /** Text as a calendar file wants it: backslashes, commas, semicolons and line breaks escaped. */
    private function escape(string $text): string
    {
        return str_replace(['\\', ',', ';', "\r\n", "\n"], ['\\\\', '\\,', '\\;', '\\n', '\\n'], $text);
    }
}
