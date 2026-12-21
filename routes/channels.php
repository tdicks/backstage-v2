<?php

use App\Models\Jam;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

/*
 * A jam's sheet: everyone who can see the sheet hears when it changes, and sees who else has it
 * open (for "Jo is editing this set").
 */
Broadcast::channel('jam.{jam}', function (User $user, Jam $jam): array|false {
    if (! $user->can('view', $jam)) {
        return false;
    }

    return ['id' => $user->id, 'name' => $user->loadMissing('person')->person->name];
});
