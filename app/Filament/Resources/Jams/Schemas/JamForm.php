<?php

namespace App\Filament\Resources\Jams\Schemas;

use App\Models\Person;
use App\Models\Venue;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Hidden;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\TimePicker;
use Filament\Forms\Components\Toggle;
use Filament\Schemas\Schema;

/** A jam's details, saved through `UpdateJam` (see EditJam). */
class JamForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Hidden::make('version'),
                TextInput::make('name')->required()->maxLength(60),
                DatePicker::make('starts_on')->label('Date')->required(),
                TimePicker::make('start_time')->label('Starts')->seconds(false)->helperText('Empty means 19:00. The host starts the jam on the night.'),
                TimePicker::make('end_time')->label('Ends')->seconds(false)->helperText('Earlier than the start means the next morning.'),
                Select::make('venue_id')
                    ->label('Venue')
                    ->options(fn (): array => Venue::query()->orderBy('name')->pluck('name', 'id')->all())
                    ->searchable(),
                Select::make('host_person_id')
                    ->label('Host')
                    ->searchable()
                    ->getSearchResultsUsing(fn (string $search): array => Person::query()
                        ->whereNotNull('user_id')
                        ->whereNull('anonymised_at')
                        ->where('name', 'like', "%{$search}%")
                        ->orderBy('name')
                        ->limit(20)
                        ->pluck('name', 'id')
                        ->all())
                    ->getOptionLabelUsing(fn (mixed $value): ?string => Person::query()->find($value)?->name),
                Textarea::make('description')->label('About')->rows(3)->maxLength(2000),
                Toggle::make('is_taking_names')->label('Taking names'),
            ])
            ->columns(1);
    }
}
