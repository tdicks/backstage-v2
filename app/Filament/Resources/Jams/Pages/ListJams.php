<?php

namespace App\Filament\Resources\Jams\Pages;

use App\Enums\JamStatus;
use App\Filament\Resources\Jams\JamResource;
use App\Models\Jam;
use Filament\Resources\Pages\ListRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;

/** Jams are added in the app ("+ New jam"), so there's no "New jam" here. */
class ListJams extends ListRecords
{
    protected static string $resource = JamResource::class;

    /**
     * @return array<string, Tab>
     */
    public function getTabs(): array
    {
        $tabs = [
            'all' => ['All', fn (Builder $query): Builder => $query],
            'upcoming' => ['Upcoming', fn (Builder $query): Builder => $query->whereIn('status', [JamStatus::Upcoming, JamStatus::InSession])],
            'finished' => ['Finished', fn (Builder $query): Builder => $query->where('status', JamStatus::Finished)],
            'deleted' => ['Deleted', fn (Builder $query): Builder => $query->onlyTrashed()],
        ];

        return collect($tabs)->map(fn (array $tab): Tab => Tab::make($tab[0])
            ->modifyQueryUsing($tab[1])
            ->badge($tab[1](Jam::query())->count()))->all();
    }
}
