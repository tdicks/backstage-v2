<?php

namespace App\Filament\Resources\Sets\Pages;

use App\Enums\JamStatus;
use App\Filament\Resources\Sets\SetResource;
use App\Models\Set;
use Filament\Resources\Pages\ManageRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;

class ManageSets extends ManageRecords
{
    protected static string $resource = SetResource::class;

    /**
     * Scheduled (on a jam still to come or on now), planned (not on a jam), past, and deleted.
     *
     * @return array<string, Tab>
     */
    public function getTabs(): array
    {
        $tabs = [
            'scheduled' => ['Scheduled', fn (Builder $query): Builder => $query->whereHas('jam', fn (Builder $jams) => $jams->whereIn('status', [JamStatus::Upcoming, JamStatus::InSession]))],
            'planned' => ['Planned', fn (Builder $query): Builder => $query->whereNull('jam_id')],
            'past' => ['Past', fn (Builder $query): Builder => $query->whereHas('jam', fn (Builder $jams) => $jams->where('status', JamStatus::Finished))],
            'deleted' => ['Deleted', fn (Builder $query): Builder => $query->onlyTrashed()],
        ];

        return collect($tabs)->map(fn (array $tab): Tab => Tab::make($tab[0])
            ->modifyQueryUsing($tab[1])
            ->badge($tab[1](Set::query())->count()))->all();
    }
}
