<?php

namespace App\Actions\Jams;

use App\Models\Jam;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Deletes a jam and every set on it. Confirmed by typing the jam's name, as it can't be undone. */
class DeleteJam
{
    public function handle(User $user, Jam $jam): void
    {
        Gate::forUser($user)->authorize('delete', $jam);

        DB::transaction(function () use ($jam): void {
            $jam->sets()->get()->each->delete();
            $jam->delete();
        });
    }
}
