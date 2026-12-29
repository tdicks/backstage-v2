<?php

namespace App\Filament\Resources\Asks;

use App\Models\Slot;
use Filament\Tables\Columns\TextColumn;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/** What both ask lists show about the part: the song and part, then the set and its jam. */
class AskColumns
{
    /** @return list<TextColumn> */
    public static function part(): array
    {
        return [
            TextColumn::make('slot.part.name')
                ->label('Part')
                ->weight('semibold')
                ->formatStateUsing(fn (Model $record): string => "{$record->slot->part->name} on {$record->slot->setSong->song->title}")
                ->description(fn (Model $record): string => self::where($record->slot)),
        ];
    }

    public static function where(Slot $slot): string
    {
        $set = $slot->setSong->set;

        return $set->name.' · '.($set->jam === null ? 'planned' : "{$set->jam->name}, {$set->jam->starts_on->format('D j M')}");
    }

    /** Sets still to be played: not played, and not on a finished jam. */
    public static function onSetsStillToPlay(Builder $slots): Builder
    {
        return $slots->whereHas('setSong.set', fn (Builder $sets) => $sets
            ->whereNull('played_at')
            ->where(fn (Builder $query) => $query->whereNull('jam_id')->orWhereHas('jam', fn (Builder $jams) => $jams->where('status', '!=', 'finished'))));
    }

    /** @return list<string> */
    public static function eagerLoad(): array
    {
        return ['slot.part', 'slot.person', 'slot.setSong.song', 'slot.setSong.set.jam'];
    }
}
