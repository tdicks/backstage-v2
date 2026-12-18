<?php

namespace App\Enums;

/**
 * Where a jam is in its life. "In session" is the night itself: the live and door views are open
 * and guest access works. Ending the jam moves it to Finished and ends every guest's access.
 */
enum JamStatus: string
{
    case Upcoming = 'upcoming';
    case InSession = 'in_session';
    case Finished = 'finished';
}
