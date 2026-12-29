<?php

namespace App\Filament\Resources\Sets\Pages;

use App\Filament\Resources\Sets\SetResource;
use Filament\Resources\Pages\ViewRecord;

class ViewSet extends ViewRecord
{
    protected static string $resource = SetResource::class;

    protected function getHeaderActions(): array
    {
        return [SetResource::edit(), SetResource::collaborators(), SetResource::move()];
    }
}
