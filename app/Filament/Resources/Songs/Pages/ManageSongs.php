<?php

namespace App\Filament\Resources\Songs\Pages;

use App\Actions\Sets\AddToSongbook;
use App\Actions\Songbook\MarkStandard;
use App\Actions\Songbook\UpdateSong;
use App\Filament\Resources\Songs\SongResource;
use App\Models\Song;
use Filament\Actions\CreateAction;
use Filament\Notifications\Notification;
use Filament\Resources\Pages\ManageRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;

/**
 * The songbook. New song goes through the app's `AddToSongbook`, so a song that's already there
 * (the same once normalised) is never doubled: the back office says so instead.
 */
class ManageSongs extends ManageRecords
{
    protected static string $resource = SongResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make()
                ->label('New song')
                ->using(function (CreateAction $action, array $data, AddToSongbook $songbook, MarkStandard $standards, UpdateSong $songs): Song {
                    $song = $songbook->handle(auth()->user(), (string) $data['title'], (string) $data['artist']);

                    if (! $song->wasRecentlyCreated) {
                        Notification::make()->title("“{$song->title}” by {$song->artist} is already in the songbook.")->danger()->send();
                        $action->halt();
                    }

                    if ((bool) ($data['is_standard'] ?? false)) {
                        $standards->handle(auth()->user(), $song, true);
                    }

                    if (filled($data['usual_parts'] ?? null)) {
                        $songs->usualParts(auth()->user(), $song, array_map('intval', array_values($data['usual_parts'])));
                    }

                    return $song;
                }),
        ];
    }

    /**
     * @return array<string, Tab>
     */
    public function getTabs(): array
    {
        $tabs = [
            'all' => ['All', fn (Builder $query): Builder => $query],
            'standards' => ['Standards', fn (Builder $query): Builder => $query->where('is_standard', true)],
            'suggested' => ['Suggested as standards', fn (Builder $query): Builder => SongResource::suggested($query)],
            'duplicates' => ['Possible duplicates', fn (Builder $query): Builder => SongResource::possibleDuplicates($query)],
            'never_played' => ['Never played', fn (Builder $query): Builder => $query->whereDoesntHave('setSongs', fn (Builder $setSongs) => $setSongs->whereNotNull('played_at'))],
        ];

        return collect($tabs)->map(fn (array $tab): Tab => Tab::make($tab[0])
            ->modifyQueryUsing($tab[1])
            ->badge($tab[1](Song::query())->count()))->all();
    }
}
