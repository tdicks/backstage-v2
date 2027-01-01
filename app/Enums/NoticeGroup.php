<?php

namespace App\Enums;

/**
 * The four plain groups people turn phone (and later email) notifications on or off for, on
 * You › Notifications. Home always shows everything. Every group comes to the phone until the
 * person turns it off.
 */
enum NoticeGroup: string
{
    case Asks = 'asks';
    case Parts = 'parts';
    case Sets = 'sets';
    case Jams = 'jams';

    public function label(): string
    {
        return match ($this) {
            self::Asks => 'Asks for you',
            self::Parts => 'Your parts',
            self::Sets => 'Sets',
            self::Jams => 'Jams',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::Asks => 'Asked to play, asked for your part, or a part you’re interested in comes free',
            self::Parts => 'Put on or taken off, answers to your swap asks, collaborating on a set, a song or set deleted, or your set goes on stage',
            self::Sets => 'Sign-ups, answers to your asks, swaps on sets you run, sets looking for a part you play',
            self::Jams => 'New jams and sets, date changes, cancellations, people you invited',
        };
    }
}
