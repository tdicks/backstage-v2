<?php

namespace App\Actions\People;

use App\Models\Person;
use Illuminate\Support\Collection;

/**
 * Back office › Guest names › merge: the same guest written in under several names, or once per
 * jam ("Big Dave" at five jams), becomes one guest whose history reads as one person.
 */
class MergeGuests
{
    public function __construct(private MovePersonHistory $move) {}

    /**
     * @param  Collection<int, Person>  $guests
     */
    public function handle(Person $kept, Collection $guests): void
    {
        $guests->reject(fn (Person $guest): bool => $guest->is($kept))
            ->each(fn (Person $guest): int => $this->move->handle($guest, $kept));
    }
}
