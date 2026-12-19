<?php

namespace App\Filament\Resources\GuestNames\Pages;

use App\Filament\Resources\GuestNames\GuestNameResource;
use Filament\Resources\Pages\ManageRecords;

class ManageGuestNames extends ManageRecords
{
    protected static string $resource = GuestNameResource::class;

    protected static ?string $title = 'Guest names';

    protected ?string $subheading = 'Names written onto sheets for people without an account. If one was really a member, “This is…” puts their slots under the member’s name.';
}
