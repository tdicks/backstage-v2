<?php

namespace App\Actions\People;

use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Back office › Members › Same person as…: someone with two accounts (an old email and a new one)
 * keeps one. Everything from the other moves to the kept account: parts on sets, the sets they
 * run, jams they host, going, notices, what they play. Then the other account is removed. The kept
 * account keeps its own name, email, password and permissions.
 */
class MergeMembers
{
    public function __construct(private MovePersonHistory $move, private RemoveMember $remove) {}

    /** @return int how many parts on sets moved */
    public function handle(User $admin, User $kept, User $merged): int
    {
        if ($kept->is($merged)) {
            throw ValidationException::withMessages(['kept' => 'Pick a different account to keep.']);
        }

        if ($kept->isRemoved() || $merged->isRemoved()) {
            throw ValidationException::withMessages(['kept' => 'A removed account can’t be merged. Bring it back first.']);
        }

        if ($merged->is($admin)) {
            throw ValidationException::withMessages(['kept' => 'You can’t merge away the account you’re using.']);
        }

        $moved = $this->move->handle($merged->person, $kept->person);
        $this->remove->handle($merged->fresh());

        return $moved;
    }
}
