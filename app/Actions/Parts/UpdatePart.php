<?php

namespace App\Actions\Parts;

use App\Models\Part;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Back office › Parts: changing a part's name, timings, standard and default flags and clashes,
 * retiring it and bringing it back. A new name that another part already has is refused: that's a
 * merge.
 */
class UpdatePart
{
    /**
     * @param  array{name?: string, short_name?: string|null, setup_seconds?: int|null, clear_seconds?: int|null, is_standard?: bool, is_default?: bool, clashes?: list<int|string>}  $changes
     */
    public function handle(Part $part, array $changes): Part
    {
        if (isset($changes['name'])) {
            $twin = Part::named($changes['name'])->first(fn (Part $other): bool => $other->isNot($part) && $other->is_active);

            if ($twin !== null) {
                throw ValidationException::withMessages([
                    'name' => "{$twin->name} is already a part. Merge the two instead.",
                ]);
            }
        }

        return DB::transaction(function () use ($part, $changes): Part {
            $part->fill(Arr::only($changes, ['name', 'short_name', 'setup_seconds', 'clear_seconds', 'is_standard', 'is_default']));

            if (array_key_exists('clashes', $changes)) {
                $part->setClashes(array_map('intval', $changes['clashes']));
                $part->forceFill(['clashes_reviewed_at' => now()]);
            }

            $part->save();

            return $part;
        });
    }

    /** The part stops being offered; sheets and people that already have it keep it. */
    public function retire(Part $part): Part
    {
        $part->forceFill(['is_active' => false, 'is_default' => false])->save();

        return $part;
    }

    /** A retired part is offered again. A merged part stays merged: its players moved to the kept part. */
    public function bringBack(Part $part): Part
    {
        if ($part->merged_into_part_id !== null) {
            throw ValidationException::withMessages(['part' => "{$part->name} was merged into another part."]);
        }

        $part->forceFill(['is_active' => true])->save();

        return $part;
    }
}
