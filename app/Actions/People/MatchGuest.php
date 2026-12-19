<?php

namespace App\Actions\People;

use App\Enums\NoticeType;
use App\Models\Person;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Collection;
use InvalidArgumentException;

/**
 * Back office › Guest names › "This is…": written-in guests were really a member, so their slots
 * (and the rest of their sheet history) move under the member's name, and the member is told.
 */
class MatchGuest
{
    public function __construct(private MovePersonHistory $move, private Notices $notices) {}

    /**
     * @param  Collection<int, Person>  $guests  every guest written in under this name
     */
    public function handle(Collection $guests, Person $member, User $admin): int
    {
        if ($member->user_id === null || $member->isAnonymised()) {
            throw new InvalidArgumentException('Guests can only be matched to a member.');
        }

        $name = (string) $guests->first()?->name;
        $moved = $guests->sum(fn (Person $guest): int => $this->move->handle($guest, $member));

        if ($moved > 0) {
            $this->notices->tell($member, NoticeType::GuestMatched, NoticeType::GuestMatched->value.':'.$member->id.':'.md5(mb_strtolower($name)), ['name' => $name, 'count' => $moved], $admin->person);
        }

        return $moved;
    }
}
