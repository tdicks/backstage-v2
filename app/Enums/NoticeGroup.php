<?php

namespace App\Enums;

/**
 * The five plain groups people turn phone (and later email) notifications on or off for, on
 * You › Notifications. Home always shows everything.
 */
enum NoticeGroup: string
{
    case Asks = 'asks';
    case Answers = 'answers';
    case Parts = 'parts';
    case Sets = 'sets';
    case Jams = 'jams';

    public function label(): string
    {
        return match ($this) {
            self::Asks => 'Asks for you',
            self::Answers => 'Answers to your asks',
            self::Parts => 'Your parts change',
            self::Sets => 'Your sets',
            self::Jams => 'Jams',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::Asks => 'Asked to play, or asked for your part',
            self::Answers => 'Yes, no, or kept',
            self::Parts => 'Put on or taken off a part, a song or set rubbed out',
            self::Sets => 'Sign-ups, helpers added or taken off',
            self::Jams => 'A new jam, a date change, cancelled',
        };
    }

    /** Whether a phone gets these until the person says otherwise. */
    public function onPhoneByDefault(): bool
    {
        return $this !== self::Sets;
    }
}
