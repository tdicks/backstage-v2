<?php

namespace App\Actions\Songbook;

use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Deletes a song from the songbook, for a mistake nobody has put on a set (agreed 2026-12-29). A
 * song that's been on a set, deleted ones included, is part of the sheet's history: merge it into
 * the right song instead. Its usual parts, who can play it and suggestions go with it.
 */
class DeleteSong
{
    public function handle(User $user, Song $song): void
    {
        Gate::forUser($user)->authorize('delete', $song);

        $sets = SetSong::withTrashed()->where('song_id', $song->id)->distinct()->count('set_id');

        if ($sets > 0) {
            throw ValidationException::withMessages([
                'song' => "“{$song->title}” is on ".($sets === 1 ? 'a set' : "{$sets} sets").". Merge “{$song->title}” into another song instead.",
            ]);
        }

        DB::transaction(function () use ($song): void {
            DB::table('legacy_imports')->where('model_type', $song->getMorphClass())->where('model_id', $song->id)->delete();
            $song->delete();
        });
    }
}
