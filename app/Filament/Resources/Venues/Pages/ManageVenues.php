<?php

namespace App\Filament\Resources\Venues\Pages;

use App\Actions\Venues\AddVenue;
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
                ->using(fn (array $data): Model => app(AddVenue::class)->handle(auth()->user(), trim((string) $data['name']), $data['address'] ?? null)),
        ];
    }
}
