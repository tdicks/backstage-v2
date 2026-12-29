<?php

namespace App\Actions\People;

use App\Models\Person;
use Illuminate\Support\Facades\DB;

/**
 * Moves everything on the sheet from one person to another: slots, "Are you going?", asks, "I can
 * play this", what they play, and for members also the sets they run, the jams they host, their
 * notices and suggestions, and who added or asked for what. Rows that would then be duplicates are
 * dropped (or, for a slot, left free). The person moved from keeps their row, pointing at the one
 * they became.
 */
class MovePersonHistory
{
    /** @return int how many slots moved */
    public function handle(Person $from, Person $to): int
    {
        return DB::transaction(function () use ($from, $to): int {
            $slots = 0;

            foreach (DB::table('slots')->where('person_id', $from->id)->get() as $slot) {
                $duplicate = DB::table('slots')
                    ->where('set_song_id', $slot->set_song_id)
                    ->where('part_id', $slot->part_id)
                    ->where('person_id', $to->id)
                    ->exists();

                DB::table('slots')->where('id', $slot->id)->update([
                    'person_id' => $duplicate ? null : $to->id,
                    'version' => DB::raw('version + 1'),
                    'updated_at' => now(),
                ]);
                $slots += $duplicate ? 0 : 1;
            }

            $this->repoint('attendances', 'person_id', ['jam_id'], $from->id, $to->id);
            $this->repoint('capabilities', 'person_id', ['song_id', 'part_id'], $from->id, $to->id);
            $this->repoint('person_parts', 'person_id', ['part_id'], $from->id, $to->id);
            $this->repoint('set_collaborators', 'person_id', ['set_id'], $from->id, $to->id);
            DB::table('slot_asks')->where('person_id', $from->id)->update(['person_id' => $to->id]);
            DB::table('swap_asks')->where('holder_person_id', $from->id)->update(['holder_person_id' => $to->id]);
            DB::table('swap_asks')->where('person_id', $from->id)->update(['person_id' => $to->id]);
            $this->repoint('standard_suggestions', 'person_id', ['song_id'], $from->id, $to->id);
            DB::table('sets')->where('owner_person_id', $from->id)->update(['owner_person_id' => $to->id]);
            DB::table('set_collaborators')->whereIn('set_id', DB::table('sets')->where('owner_person_id', $to->id)->select('id'))->where('person_id', $to->id)->delete();
            DB::table('jams')->where('host_person_id', $from->id)->update(['host_person_id' => $to->id]);
            DB::table('notices')->where('person_id', $from->id)->update(['person_id' => $to->id]);
            DB::table('slot_asks')->where('asked_by_person_id', $from->id)->update(['asked_by_person_id' => $to->id]);
            DB::table('set_songs')->where('asked_by_person_id', $from->id)->update(['asked_by_person_id' => $to->id]);
            DB::table('songs')->where('added_by_person_id', $from->id)->update(['added_by_person_id' => $to->id]);
            DB::table('parts')->where('added_by_person_id', $from->id)->update(['added_by_person_id' => $to->id]);
            DB::table('attendances')->where('written_in_by_person_id', $from->id)->update(['written_in_by_person_id' => $to->id]);
            DB::table('legacy_imports')->where('model_type', $from->getMorphClass())->where('model_id', $from->id)->update(['model_id' => $to->id]);
            DB::table('people')->where('merged_into_person_id', $from->id)->update(['merged_into_person_id' => $to->id]);

            $from->forceFill(['merged_into_person_id' => $to->id])->save();

            return $slots;
        });
    }

    /**
     * @param  list<string>  $owners  the other columns of the table's unique key
     */
    private function repoint(string $table, string $column, array $owners, int $fromId, int $toId): void
    {
        foreach (DB::table($table)->where($column, $fromId)->get() as $row) {
            $duplicate = DB::table($table)->where($column, $toId);

            foreach ($owners as $owner) {
                $duplicate->where($owner, $row->{$owner});
            }

            if ($duplicate->exists()) {
                DB::table($table)->where('id', $row->id)->delete();
            } else {
                DB::table($table)->where('id', $row->id)->update([$column => $toId]);
            }
        }
    }
}
