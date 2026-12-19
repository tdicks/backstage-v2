<?php

namespace App\Actions\Songbook;

use App\Enums\NoticeType;
use App\Models\Song;
use App\Models\StandardSuggestion;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Marks a song as a standard, or not. Admins only; the same action backs the back office (Songs)
 * and the app's songbook, where it comes with Undo. Marking a song answers its open suggestions
 * and tells the people who suggested it; unmarking it soon after (Undo) reopens them and takes the
 * notices back.
 */
class MarkStandard
{
    public function __construct(private Notices $notices) {}

    public function handle(User $user, Song $song, bool $isStandard): Song
    {
        Gate::forUser($user)->authorize('markStandard', $song);

        DB::transaction(function () use ($user, $song, $isStandard): void {
            $song->forceFill(['is_standard' => $isStandard])->save();

            $isStandard ? $this->accept($user, $song) : $this->reopenRecent($song);
        });

        return $song;
    }

    private function accept(User $user, Song $song): void
    {
        $suggestions = $song->standardSuggestions()->open()->with('person')->get();

        foreach ($suggestions as $suggestion) {
            $suggestion->forceFill(['outcome' => StandardSuggestion::Accepted, 'answered_at' => now()])->save();

            if ($suggestion->person !== null) {
                $this->notices->tell($suggestion->person, NoticeType::StandardAccepted, $this->key($song, $suggestion), [
                    'song' => $song->title,
                    'song_id' => $song->id,
                ], $user->person);
            }
        }
    }

    private function reopenRecent(Song $song): void
    {
        $recent = $song->standardSuggestions()
            ->where('outcome', StandardSuggestion::Accepted)
            ->where('answered_at', '>=', now()->subMinutes(10))
            ->get();

        foreach ($recent as $suggestion) {
            $suggestion->forceFill(['outcome' => null, 'answered_at' => null])->save();
            $this->notices->retract($this->key($song, $suggestion));
        }
    }

    private function key(Song $song, StandardSuggestion $suggestion): string
    {
        return NoticeType::StandardAccepted->value.':song:'.$song->id.':'.$suggestion->id;
    }
}
