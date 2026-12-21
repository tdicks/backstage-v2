<?php

namespace App\Actions\Sheet;

use App\Enums\NoticeType;
use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Person;
use App\Models\Slot;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Undo for a swap: "Swap to drums" by the person themselves, or "Move Jo to drums" by whoever runs
 * the set. The name comes off the new part and goes back on the parts the swap freed, where they're
 * still free (and, for your own name, you could still sign up). Says which couldn't go back.
 */
class SwapBack
{
    public function __construct(private Notices $notices) {}

    /**
     * @param  list<int>  $freedIds
     * @return array{slot: Slot, not_back: list<string>}
     */
    public function handle(User $user, Slot $slot, int $version, array $freedIds): array
    {
        Slot::loadForSheet($slot);
        $person = $slot->person;

        if ($person === null || ! $slot->isVersion($version)) {
            throw new StaleVersion(new SlotResource($slot), 'This part changed. Have another look.');
        }

        $isOwnName = $person->id === $user->person->id;
        Gate::forUser($user)->authorize($isOwnName ? 'takeNameOff' : 'manage', $slot);

        $notBack = DB::transaction(function () use ($user, $slot, $person, $freedIds, $isOwnName): array {
            Slot::query()->whereKey($slot->id)->where('person_id', $person->id)->update([
                'person_id' => null,
                'version' => DB::raw('version + 1'),
                'updated_at' => now(),
            ]);
            Slot::dropSwapAsks($slot->id);

            return Slot::query()
                ->where('set_song_id', $slot->set_song_id)
                ->whereKey($freedIds)
                ->get()
                ->reject(fn (Slot $freed): bool => $this->putBack($user, $freed, $person, $isOwnName))
                ->map(function (Slot $freed): string {
                    $freed->refresh()->load(['part', 'person']);

                    return mb_strtolower($freed->part->name).($freed->person !== null ? " ({$freed->person->displayName()} has this part)" : '');
                })
                ->values()
                ->all();
        });

        if (! $isOwnName) {
            $this->notices->retract(NoticeType::PutOn->value.':slot:'.$slot->id.':'.$person->id);
        }

        $slot = $slot->fresh() ?? $slot;
        $slot->unsetRelations();

        return ['slot' => Slot::loadForSheet($slot), 'not_back' => $notBack];
    }

    private function putBack(User $user, Slot $slot, Person $person, bool $isOwnName): bool
    {
        Slot::loadForSheet($slot);

        if (! $slot->isFree() || Gate::forUser($user)->denies($isOwnName ? 'signUp' : 'manage', $slot)) {
            return false;
        }

        return Slot::query()->whereKey($slot->id)->whereNull('person_id')->update([
            'person_id' => $person->id,
            'version' => DB::raw('version + 1'),
            'updated_at' => now(),
        ]) > 0;
    }
}
