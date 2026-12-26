<?php

namespace App\Actions\Sets;

use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SheetSetResource;
use App\Models\Set;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Renames a set (its owner), or opens and closes its sign-ups and writes its description (anyone
 * running it). The write only
 * lands on the version the person saw. From the back office (`$correcting`) an admin can change
 * any of it, and who runs the set, at any time. The jam's host or an admin changing someone else's
 * set tells its owner. Featuring a set is for the jam's host and admins; it doesn't move the set
 * in the running order.
 */
class UpdateSet
{
    public function __construct(private Notices $notices) {}

    /**
     * @param  array{name?: string, description?: string|null, is_taking_names?: bool, is_featured?: bool, is_looking_for_performers?: bool, owner_person_id?: int}  $changes
     */
    public function handle(User $user, Set $set, int $version, array $changes, bool $correcting = false): Set
    {
        $set->loadMissing(['jam', 'collaborators']);
        $gate = Gate::forUser($user);
        $previousName = $set->name;
        $previousDescription = $set->description;

        if ($correcting || array_key_exists('owner_person_id', $changes)) {
            $gate->authorize('correct', $set);
        }

        if (! $correcting && array_key_exists('name', $changes)) {
            $gate->authorize('rename', $set);
        }

        if (! $correcting && (array_key_exists('is_taking_names', $changes) || array_key_exists('description', $changes))) {
            $gate->authorize('manage', $set);
        }

        if (! $correcting && array_key_exists('is_featured', $changes)) {
            $gate->authorize('feature', $set);
        }

        if (! $correcting && array_key_exists('is_looking_for_performers', $changes)) {
            $gate->authorize('lookForPerformers', $set);
        }

        // Looking for performers also opens the set's own sign-ups, so it lands on a jam open
        // (agreed 2026-12-26). It isn't a change of its own, so the owner isn't told about it.
        $columns = ($changes['is_looking_for_performers'] ?? false) === true && $set->jam_id === null && ! array_key_exists('is_taking_names', $changes)
            ? [...$changes, 'is_taking_names' => true]
            : $changes;

        $updated = Set::query()
            ->whereKey($set->id)
            ->where('version', $version)
            ->update([...$columns, 'version' => DB::raw('version + 1'), 'updated_at' => now()]);

        $set = Set::loadForSheet($set->fresh() ?? $set, $user->person);

        if ($updated === 0) {
            throw new StaleVersion(new SheetSetResource($set), 'Someone else changed this set. Have another look.');
        }

        if (! $correcting) {
            $this->tellOwner($user, $set, $previousName, $previousDescription, $changes);

            if (isset($changes['is_looking_for_performers']) && $user->person !== null) {
                if ($changes['is_looking_for_performers']) {
                    $this->notices->lookingForPerformers($set, $user->person);
                } else {
                    $this->notices->stoppedLooking($set);
                }
            }
        }

        return $set;
    }

    /**
     * @param  array{name?: string, description?: string|null, is_taking_names?: bool, is_featured?: bool, is_looking_for_performers?: bool, owner_person_id?: int}  $changes
     */
    private function tellOwner(User $user, Set $set, string $previousName, ?string $previousDescription, array $changes): void
    {
        if (array_key_exists('description', $changes) && $changes['description'] !== $previousDescription) {
            $this->notices->setChanged($user, $set, 'rewrote the description');
        }

        if (isset($changes['name']) && $changes['name'] !== $previousName) {
            $this->notices->setChanged($user, $set, "renamed this set from {$previousName}", "renamed this set from {$changes['name']}");
        }

        if (isset($changes['is_featured'])) {
            $this->notices->setChanged(
                $user,
                $set,
                $changes['is_featured'] ? 'featured this set' : 'stopped featuring this set',
                $changes['is_featured'] ? 'stopped featuring this set' : 'featured this set',
            );
        }

        if (isset($changes['is_looking_for_performers'])) {
            $this->notices->setChanged(
                $user,
                $set,
                $changes['is_looking_for_performers'] ? 'started looking for performers' : 'stopped looking for performers',
                $changes['is_looking_for_performers'] ? 'stopped looking for performers' : 'started looking for performers',
            );
        }

        if (isset($changes['is_taking_names'])) {
            $this->notices->setChanged(
                $user,
                $set,
                $changes['is_taking_names'] ? 'opened sign-ups' : 'closed sign-ups',
                $changes['is_taking_names'] ? 'closed sign-ups' : 'opened sign-ups',
            );
        }
    }
}
