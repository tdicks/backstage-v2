<?php

namespace App\Enums;

/**
 * What to do with a v1 song that nearly matches a songbook song (see data-import.md).
 */
enum SongReviewDecision: string
{
    /** The same song: use the songbook song it looks like. */
    case Merge = 'merge';

    /** A different song: import it as its own song and stop asking. */
    case KeepSeparate = 'separate';

    /** A mistyped title or artist: import it with the corrected one. */
    case FixTitle = 'fix-title';
}
