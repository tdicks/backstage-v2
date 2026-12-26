<?php

namespace App\Filament\Resources\Venues\Pages;

use App\Actions\Venues\AddVenue;
use App\Actions\Venues\UpdateVenue;
use App\Filament\Resources\Venues\VenueResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;
use Illuminate\Database\Eloquent\Model;

class ManageVenues extends ManageRecords
{
    protected static string $resource = VenueResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make()
                ->label('New venue')
                ->using(function (array $data): Model {
                    $venue = app(AddVenue::class)->handle(auth()->user(), trim((string) $data['name']), $data['address'] ?? null);

                    return filled($data['last_orders_at'] ?? null)
                        ? app(UpdateVenue::class)->handle(auth()->user(), $venue, ['last_orders_at' => $data['last_orders_at']])
                        : $venue;
                }),
        ];
    }
}
