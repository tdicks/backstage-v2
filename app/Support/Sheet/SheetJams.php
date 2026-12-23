<?php

namespace App\Support\Sheet;

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SwapAsk;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\DB;

/**
 * Which jams' sheets a request's route models belong to. Reads the database directly, so it works
 * for soft-deleted models and doesn't trip lazy loading.
 */
class SheetJams
{
    /**
     * @return list<int>
     */
    public static function forRoute(?Route $route): array
    {
        if ($route === null) {
            return [];
        }

        $ids = [];

        foreach ($route->parameters() as $parameter) {
            $ids[] = match (true) {
                $parameter instanceof Jam => $parameter->id,
                $parameter instanceof Attendance => $parameter->jam_id,
                $parameter instanceof Set => self::ofSet($parameter->id),
                $parameter instanceof SetSong => self::ofSetSong($parameter->id),
                $parameter instanceof Slot => self::ofSlot($parameter->id),
                $parameter instanceof SlotAsk, $parameter instanceof SwapAsk => self::ofSlot($parameter->slot_id),
                default => null,
            };
        }

        return self::clean($ids);
    }

    /**
     * The planned sets (no jam) a request's route models belong to, for their own pages' channels.
     *
     * @return list<int>
     */
    public static function plannedSetsForRoute(?Route $route): array
    {
        if ($route === null) {
            return [];
        }

        $setIds = [];

        foreach ($route->parameters() as $parameter) {
            $setIds[] = match (true) {
                $parameter instanceof Set => $parameter->id,
                $parameter instanceof SetSong => self::setOfSetSong($parameter->id),
                $parameter instanceof Slot => self::setOfSlot($parameter->id),
                $parameter instanceof SlotAsk, $parameter instanceof SwapAsk => self::setOfSlot($parameter->slot_id),
                default => null,
            };
        }

        $setIds = self::clean($setIds);

        return $setIds === [] ? [] : self::clean(DB::table('sets')->whereIn('id', $setIds)->whereNull('jam_id')->pluck('id')->all());
    }

    /**
     * @param  array<int, int|string|null>  $ids
     * @return list<int>
     */
    public static function clean(array $ids): array
    {
        return array_values(array_unique(array_map('intval', array_filter($ids, fn (mixed $id): bool => $id !== null && $id !== ''))));
    }

    private static function ofSet(int $setId): ?int
    {
        $jamId = DB::table('sets')->where('id', $setId)->value('jam_id');

        return $jamId === null ? null : (int) $jamId;
    }

    private static function ofSetSong(int $setSongId): ?int
    {
        $setId = self::setOfSetSong($setSongId);

        return $setId === null ? null : self::ofSet($setId);
    }

    private static function ofSlot(int $slotId): ?int
    {
        $setId = self::setOfSlot($slotId);

        return $setId === null ? null : self::ofSet($setId);
    }

    private static function setOfSetSong(int $setSongId): ?int
    {
        $setId = DB::table('set_songs')->where('id', $setSongId)->value('set_id');

        return $setId === null ? null : (int) $setId;
    }

    private static function setOfSlot(int $slotId): ?int
    {
        $setSongId = DB::table('slots')->where('id', $slotId)->value('set_song_id');

        return $setSongId === null ? null : self::setOfSetSong((int) $setSongId);
    }
}
