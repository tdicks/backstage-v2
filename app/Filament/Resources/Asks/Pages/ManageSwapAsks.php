<?php

namespace App\Filament\Resources\Asks\Pages;

use App\Filament\Resources\Asks\SwapAskResource;
use Filament\Resources\Pages\ManageRecords;

class ManageSwapAsks extends ManageRecords
{
    protected static string $resource = SwapAskResource::class;

    protected static ?string $title = 'Asks for a part';
}
