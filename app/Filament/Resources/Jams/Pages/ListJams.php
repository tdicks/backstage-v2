<?php

namespace App\Filament\Resources\Jams\Pages;

use App\Actions\Jams\AddJam;
use App\Actions\Jams\UpdateJam;
use App\Enums\JamStatus;
use App\Filament\Resources\Jams\JamResource;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Models\Jam;
use App\Models\Venue;
use Filament\Actions\CreateAction;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\TimePicker;
use Filament\Resources\Pages\ListRecords;
use Filament\Schemas\Components\Tabs\Tab;
use Illuminate\Database\Eloquent\Builder;

/** Every jam, with New jam through the app's `AddJam`, so members hear about it the same way. */
class ListJams extends ListRecords
{
    protected static string $resource = JamResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make()
                ->label('New jam')
                ->modalDescription('Members who’ve been to a jam in the last six months are told it’s on the sheet.')
                ->schema([
                    DatePicker::make('starts_on')->label('Date')->required(),
                    TextInput::make('name')->maxLength(120)->placeholder('Friday jam')->helperText('Leave empty to name the jam after its weekday.'),
                    TimePicker::make('start_time')->label('Starts')->seconds(false)->helperText('Empty means 19:00. The host starts the jam on the night.'),
                    TimePicker::make('end_time')->label('Ends')->seconds(false)->helperText('Earlier than the start means the next morning.'),
                    Select::make('venue_id')
                        ->label('Venue')
                        ->options(fn (): array => Venue::query()->orderBy('name')->pluck('name', 'id')->all())
                        ->searchable(),
                    SheetPickers::member('host_person_id', 'Host')->helperText('Leave empty to host the jam yourself.'),
                    Textarea::make('description')->label('About')->rows(3)->maxLength(2000),
                ])
                ->using(function (array $data, AddJam $jams, UpdateJam $updates): Jam {
                    $time = fn (?string $value): ?string => filled($value) ? substr($value, 0, 5) : null;
                    $jam = $jams->handle(auth()->user(), [
                        'starts_on' => (string) $data['starts_on'],
                        'name' => filled($data['name'] ?? null) ? trim((string) $data['name']) : null,
                        'start_time' => $time($data['start_time'] ?? null),
                        'end_time' => $time($data['end_time'] ?? null),
                        'venue_id' => filled($data['venue_id'] ?? null) ? (int) $data['venue_id'] : null,
                        'description' => filled($data['description'] ?? null) ? trim((string) $data['description']) : null,
                    ]);

                    if (filled($data['host_person_id'] ?? null) && (int) $data['host_person_id'] !== $jam->host_person_id) {
                        $jam = $updates->handle(auth()->user(), $jam, $jam->version, ['host_person_id' => (int) $data['host_person_id']]);
                    }

                    return $jam;
                })
                ->successRedirectUrl(fn (Jam $record): string => JamResource::getUrl('edit', ['record' => $record])),
        ];
    }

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
