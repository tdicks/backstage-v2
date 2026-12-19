<?php

namespace App\Filament\Resources\Songs\Pages;

use App\Filament\Resources\Songs\SongResource;
use App\Models\Song;
use Filament\Resources\Pages\ManageRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;

/**
 * Songs are added from the app's search (Deezer or typed), so there's no "New song" here.
 */
class ManageSongs extends ManageRecords
{
    protected static string $resource = SongResource::class;

    /**
     * @return array<string, Tab>
     */
    public function getTabs(): array
    {
        $tabs = [
            'all' => ['All', fn (Builder $query): Builder => $query],
            'standards' => ['Standards', fn (Builder $query): Builder => $query->where('is_standard', true)],
            'duplicates' => ['Possible duplicates', fn (Builder $query): Builder => SongResource::possibleDuplicates($query)],
            'never_played' => ['Never played', fn (Builder $query): Builder => $query->whereDoesntHave('setSongs', fn (Builder $setSongs) => $setSongs->whereNotNull('played_at'))],
        ];

        return collect($tabs)->map(fn (array $tab): Tab => Tab::make($tab[0])
            ->modifyQueryUsing($tab[1])
            ->badge($tab[1](Song::query())->count()))->all();
    }
}
