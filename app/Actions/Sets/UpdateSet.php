<?php

namespace App\Actions\Sets;

use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SheetSetResource;
use App\Models\Set;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Renames a set (its owner) or stops and starts it taking names (anyone running it). The write only
 * lands on the version the person saw.
 */
class UpdateSet
{
    /**
     * @param  array{name?: string, is_taking_names?: bool}  $changes
     */
    public function handle(User $user, Set $set, int $version, array $changes): Set
    {
        $set->loadMissing(['jam', 'collaborators']);
        $gate = Gate::forUser($user);

        if (array_key_exists('name', $changes)) {
            $gate->authorize('rename', $set);
        }

        if (array_key_exists('is_taking_names', $changes)) {
            $gate->authorize('manage', $set);
        }

        $updated = Set::query()
            ->whereKey($set->id)
            ->where('version', $version)
            ->update([...$changes, 'version' => DB::raw('version + 1'), 'updated_at' => now()]);

        $set = Set::loadForSheet($set->fresh() ?? $set, $user->person);

        if ($updated === 0) {
            throw new StaleVersion(new SheetSetResource($set), 'Someone else changed this set. Have another look.');
        }

        return $set;
    }
}
