<?php

namespace App\Support\Songbook;

use App\Enums\SongMatch;
use Illuminate\Support\Str;

/**
 * The one place song titles and artists are compared (see .ai/rules/domain/songbook.md).
 * Used by the songbook lookup and the v1 importer alike.
 */
class SongNormaliser
{
    /**
     * Version tags: a bracketed group or a part after a dash that is wholly one of these is
     * dropped from a title. Matched without regard to case.
     */
    private const string VERSION_TAG = '(?:'
        .'(?:\d{4}\s+)?(?:digital(?:ly)?\s+)?remaster(?:ed)?(?:\s+version)?(?:\s+\d{4})?'
        .'|live(?:\s+(?:at|in|from|on)\b.*)?(?:\s+version)?'
        .'|(?:radio|single|album)\s+(?:edit|version|mix)'
        .'|(?:mono|stereo)(?:\s+version|\s+mix)?'
        .'|(?:\d{4}\s+)?demo(?:\s+version)?'
        .'|bonus\s+track'
        .'|deluxe(?:\s+(?:edition|version))?'
        .'|edit'
        .')';

    /** A featured-artist credit word. */
    private const string FEATURING = '(?:feat\.?|ft\.?|featuring)';

    /** The clean, comparable form of a title, e.g. "Enter Sandman (Remastered)" → "enter sandman". */
    public function title(string $title): string
    {
        return $this->finish($this->stripVersionTags($this->stripFeaturing($this->prepare($title))));
    }

    /**
     * The title as the songbook stores it: version tags and featured artists dropped, the rest
     * as written, e.g. "Enter Sandman (Live at Download)" → "Enter Sandman".
     */
    public function displayTitle(string $title): string
    {
        $text = trim((string) preg_replace('/\s+/u', ' ', $title));
        $clean = $this->stripVersionTags($this->stripFeaturing($text));

        return $clean === '' ? $text : $clean;
    }

    /** The clean, comparable form of an artist, e.g. "The Rolling Stones" → "rolling stones". */
    public function artist(string $artist): string
    {
        return $this->finish($this->stripFeaturing($this->prepare($artist)));
    }

    /** Compares two songs by title and artist. Neither side needs to be normalised first. */
    public function compare(string $titleA, string $artistA, string $titleB, string $artistB): SongMatch
    {
        $titles = $this->compareText($this->title($titleA), $this->title($titleB));
        $artists = $this->compareText($this->artist($artistA), $this->artist($artistB));

        if ($titles === SongMatch::Exact && $artists === SongMatch::Exact) {
            return SongMatch::Exact;
        }

        if ($titles === SongMatch::Different || $artists === SongMatch::Different) {
            return SongMatch::Different;
        }

        return SongMatch::Near;
    }

    /**
     * Two normalised strings: exact, near (a typo or two, or nearly all the same words), or
     * different. Short strings allow no typos, so "alive" and "olive" stay apart.
     */
    private function compareText(string $a, string $b): SongMatch
    {
        if ($a === $b) {
            return SongMatch::Exact;
        }

        $shorter = min(strlen($a), strlen($b));
        $allowedTypos = $shorter >= 12 ? 2 : ($shorter >= 6 ? 1 : 0);

        if ($allowedTypos > 0 && levenshtein($a, $b) <= $allowedTypos) {
            return SongMatch::Near;
        }

        $wordsA = array_unique(explode(' ', $a));
        $wordsB = array_unique(explode(' ', $b));
        $shared = count(array_intersect($wordsA, $wordsB));
        $all = count(array_unique([...$wordsA, ...$wordsB]));

        if ($shared >= 2 && $shared / $all >= 0.75) {
            return SongMatch::Near;
        }

        return SongMatch::Different;
    }

    /** Plain lowercase ASCII with tidy spacing, ready for the tag rules. */
    private function prepare(string $text): string
    {
        $text = Str::lower(Str::ascii($text));

        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }

    /** Drops "(feat. X)", "[ft. X]" and a trailing "feat. X" / "featuring X". */
    private function stripFeaturing(string $text): string
    {
        $text = (string) preg_replace('/\s*[\(\[]\s*'.self::FEATURING.'\s[^\)\]]*[\)\]]/iu', '', $text);

        return trim((string) preg_replace('/\s+'.self::FEATURING.'\s.*$/iu', '', $text));
    }

    /** Drops version tags at the end, in brackets or after a dash, as many as there are. */
    private function stripVersionTags(string $text): string
    {
        do {
            $before = $text;
            $text = (string) preg_replace('/\s*[\(\[]\s*'.self::VERSION_TAG.'\s*[\)\]]\s*$/iu', '', $text);
            $text = trim((string) preg_replace('/\s+[-–—]\s+'.self::VERSION_TAG.'\s*$/iu', '', $text));
        } while ($text !== $before);

        return $text;
    }

    /** "&" → "and", punctuation out, spacing collapsed, a leading "the" dropped. */
    private function finish(string $text): string
    {
        $text = str_replace('&', ' and ', $text);
        $text = (string) preg_replace("/['’`]/u", '', $text);
        $text = trim((string) preg_replace('/[^a-z0-9]+/u', ' ', $text));

        return (string) preg_replace('/^the\s+/', '', $text);
    }
}
