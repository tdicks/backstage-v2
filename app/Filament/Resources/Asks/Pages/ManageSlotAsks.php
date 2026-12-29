<?php

namespace App\Filament\Resources\Asks\Pages;

use App\Filament\Resources\Asks\SlotAskResource;
use Filament\Resources\Pages\ManageRecords;

class ManageSlotAsks extends ManageRecords
{
    protected static string $resource = SlotAskResource::class;

    protected static ?string $title = 'Asks to play';
}
