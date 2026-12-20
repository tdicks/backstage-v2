<?php

namespace App\Filament\Resources\Jams\Schemas;

use App\Models\Part;
use App\Models\Person;
use App\Models\Slot;
use App\Models\Song;
use Filament\Forms\Components\Select;
use Filament\Schemas\Components\Utilities\Get;
use Illuminate\Database\Eloquent\Builder;

/**
 * The back office's pickers for a jam's sheet: a member, anyone who can play (members and
 * guests), a songbook song or a part. Also the note shown when a choice breaks a part rule, which
 * the back office allows (agreed 2026-12-20).
 */
class SheetPickers
{
    public static function member(string $name, string $label): Select
    {
        return Select::make($name)
            ->label($label)
            ->searchable()
            ->getSearchResultsUsing(fn (string $search): array => self::people($search)->whereNotNull('user_id')->pluck('name', 'id')->all())
            ->getOptionLabelUsing(fn (mixed $value): ?string => Person::query()->find($value)?->name);
    }

    /** Members and written-in guests; guests are marked. */
    public static function player(string $name, string $label): Select
    {
        return Select::make($name)
            ->label($label)
            ->placeholder('Free')
            ->searchable()
            ->getSearchResultsUsing(fn (string $search): array => self::people($search)
                ->get(['id', 'name', 'user_id'])
                ->mapWithKeys(fn (Person $person): array => [$person->id => self::playerLabel($person)])
                ->all())
            ->getOptionLabelUsing(fn (mixed $value): ?string => ($person = Person::query()->find($value)) ? self::playerLabel($person) : null);
    }

    public static function song(string $name = 'song_id'): Select
    {
        return Select::make($name)
            ->label('Song')
            ->required()
            ->searchable()
            ->getSearchResultsUsing(fn (string $search): array => Song::query()
                ->where(fn (Builder $query) => $query->where('title', 'like', "%{$search}%")->orWhere('artist', 'like', "%{$search}%"))
                ->orderBy('title')
                ->limit(20)
                ->get(['id', 'title', 'artist'])
                ->mapWithKeys(fn (Song $song): array => [$song->id => "{$song->title} · {$song->artist}"])
                ->all())
            ->getOptionLabelUsing(fn (mixed $value): ?string => ($song = Song::query()->find($value)) ? "{$song->title} · {$song->artist}" : null);
    }

    public static function part(string $name = 'part_id'): Select
    {
        return Select::make($name)
            ->label('Part')
            ->required()
            ->searchable()
            ->options(fn (): array => Part::query()->where('is_active', true)->orderBy('position')->pluck('name', 'id')->all());
    }

    /**
     * The note under a part in "Who plays" when the chosen person is also on a part that clashes
     * with it, or on the same part, elsewhere on the form. Saving still goes ahead.
     *
     * @param  iterable<int, Slot>  $slots  the song's slots, with parts
     */
    public static function clashNote(Slot $slot, iterable $slots, Get $get): ?string
    {
        $personId = $get("slot_{$slot->id}");

        if (blank($personId)) {
            return null;
        }

        $clashes = Part::conflictMap()[$slot->part_id] ?? [];
        $name = Person::query()->find($personId)?->displayName() ?? 'They';

        foreach ($slots as $other) {
            if ($other->id === $slot->id || (string) $get("slot_{$other->id}") !== (string) $personId) {
                continue;
            }

            if ($other->part_id === $slot->part_id) {
                return "⚠ {$name} is on {$other->part->name} twice for this song, which can't be saved.";
            }

            if (in_array($other->part_id, $clashes, true)) {
                return "⚠ {$name} is on ".mb_strtolower($other->part->name).' for this song, which clashes with '.mb_strtolower($slot->part->name).'. Saving keeps them on both.';
            }
        }

        return null;
    }

    /** @return Builder<Person> */
    private static function people(string $search): Builder
    {
        return Person::query()
            ->whereNull('anonymised_at')
            ->whereNull('merged_into_person_id')
            ->where('name', 'like', "%{$search}%")
            ->orderBy('name')
            ->limit(20);
    }

    private static function playerLabel(Person $person): string
    {
        return $person->user_id === null ? "{$person->name} (guest)" : $person->name;
    }
}
