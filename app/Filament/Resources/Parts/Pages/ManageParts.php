<?php

namespace App\Filament\Resources\Parts\Pages;

use App\Actions\Sets\Parts;
use App\Filament\Resources\Parts\PartResource;
use App\Models\Part;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;

class ManageParts extends ManageRecords
{
    protected static string $resource = PartResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make()
                ->label('New part')
                ->using(function (array $data, Parts $parts): Part {
                    $part = $parts->writeIn(auth()->user()->person, $data['name']);
                    $part->update(Arr::only($data, ['short_name', 'setup_seconds', 'clear_seconds', 'is_standard', 'is_default']));
                    $part->setClashes(array_map('intval', $data['clashes'] ?? []));
                    $part->forceFill(['clashes_reviewed_at' => now()])->save();

                    return $part;
                }),
        ];
    }

    /**
     * Retired parts (including merged ones) only show under their own tab.
     *
     * @return array<string, Tab>
     */
    public function getTabs(): array
    {
        $tabs = [
            'all' => ['All', fn (Builder $query): Builder => $query->where('is_active', true)],
            'standard' => ['Standard', fn (Builder $query): Builder => $query->where('is_active', true)->where('is_standard', true)],
            'written_in' => ['Written in', fn (Builder $query): Builder => $query->where('is_active', true)->where('is_standard', false)],
            'clashes' => ['No clashes set', fn (Builder $query): Builder => $query->clashesToCheck()],
            'default' => ['Default for new songs', fn (Builder $query): Builder => $query->where('is_active', true)->where('is_default', true)],
            'retired' => ['Retired', fn (Builder $query): Builder => $query->where('is_active', false)],
        ];

        return collect($tabs)->map(fn (array $tab): Tab => Tab::make($tab[0])
            ->modifyQueryUsing($tab[1])
            ->badge($tab[1](Part::query())->count()))->all();
    }
}
