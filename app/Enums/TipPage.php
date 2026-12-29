<?php

namespace App\Enums;

/**
 * The pages that have intro tips (agreed 2026-12-29): the ones people land on most. The wording
 * lives in the app (`resources/js/features/tips/tips.ts`); the server only remembers which pages'
 * tips each person has seen.
 */
enum TipPage: string
{
    case Home = 'home';
    case Jam = 'jam';
    case Set = 'set';
    case Songbook = 'songbook';
}
