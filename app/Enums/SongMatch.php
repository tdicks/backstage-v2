<?php

namespace App\Enums;

/**
 * How two songbook entries compare once normalised. An exact match is the same song; a near
 * match is only ever offered ("already in the songbook") or sent for review, never merged silently.
 */
enum SongMatch: string
{
    case Exact = 'exact';
    case Near = 'near';
    case Different = 'different';
}
