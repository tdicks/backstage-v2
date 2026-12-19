<?php

namespace App\Actions\Parts;

use App\Models\Part;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Back office › Parts › Merge: near-duplicates ("Sax", "Saxophone") become the one kept. Everyone
 * who plays them, every slot on a sheet, every song's usual parts, "I can play this" and clashes
 * move over; the others are retired and remember where they went, so writing in an old name finds
 * the kept part.
 */
class MergeParts
{
    /**
     * @param  Collection<int, Part>  $merged
     */
    public function handle(Part $kept, Collection $merged): void
    {
        $merged = $merged->reject(fn (Part $part): bool => $part->is($kept))->values();

        if ($merged->isEmpty()) {
            throw new InvalidArgumentException('Pick at least one other part to merge.');
        }

        DB::transaction(function () use ($kept, $merged): void {
            $ids = $merged->map(fn (Part $part): int => $part->id)->all();

            $this->repoint('person_parts', ['person_id'], $ids, $kept->id);
            $this->repoint('song_parts', ['song_id'], $ids, $kept->id);
            $this->repoint('capabilities', ['person_id', 'song_id'], $ids, $kept->id);
            $this->repointSlots($ids, $kept->id);

            $clashes = collect([$kept, ...$merged])->flatMap(fn (Part $part): array => $part->clashIds())
                ->reject(fn (int $id): bool => $id === $kept->id || in_array($id, $ids, true))
                ->unique()
                ->values()
                ->all();
            $kept->setClashes($clashes);
            DB::table('part_conflicts')->whereIn('part_id', $ids)->orWhereIn('conflicting_part_id', $ids)->delete();

            Part::query()->whereKey($ids)->update(['is_active' => false, 'is_default' => false, 'merged_into_part_id' => $kept->id]);
            Part::query()->whereIn('merged_into_part_id', $ids)->update(['merged_into_part_id' => $kept->id]);
        });
    }

    /**
     * Moves rows on a pivot table to the kept part, dropping any that would then be duplicates.
     *
     * @param  list<string>  $owners  the other columns of the table's unique key
     * @param  list<int>  $ids
     */
    private function repoint(string $table, array $owners, array $ids, int $keptId): void
    {
        foreach (DB::table($table)->whereIn('part_id', $ids)->get() as $row) {
            $duplicate = DB::table($table)->where('part_id', $keptId);

            foreach ($owners as $owner) {
                $duplicate->where($owner, $row->{$owner});
            }

            if ($duplicate->exists()) {
                DB::table($table)->where('id', $row->id)->delete();
            } else {
                DB::table($table)->where('id', $row->id)->update(['part_id' => $keptId]);
            }
        }
    }

    /**
     * Slots move over too. Someone down for both parts on the same song keeps one; the other slot
     * is left free (it's history either way, and the sheet still adds up).
     *
     * @param  list<int>  $ids
     */
    private function repointSlots(array $ids, int $keptId): void
    {
        foreach (DB::table('slots')->whereIn('part_id', $ids)->get() as $slot) {
            $clash = $slot->person_id !== null && DB::table('slots')
                ->where('set_song_id', $slot->set_song_id)
                ->where('person_id', $slot->person_id)
                ->where('part_id', $keptId)
                ->exists();

            DB::table('slots')->where('id', $slot->id)->update([
                'part_id' => $keptId,
                ...($clash ? ['person_id' => null] : []),
                'version' => DB::raw('version + 1'),
                'updated_at' => now(),
            ]);
        }
    }
}
