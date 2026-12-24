<?php

namespace App\Filament\Resources\Jams\Pages;

use App\Actions\Jams\UpdateJam;
use App\Exceptions\StaleVersion;
use App\Filament\Resources\Jams\JamResource;
use App\Filament\Resources\SavedSince;
use App\Models\Jam;
use Filament\Resources\Pages\EditRecord;
use Illuminate\Database\Eloquent\Model;

/** A jam's details, with who was there, its sets and its songs underneath. */
class EditJam extends EditRecord
{
    protected static string $resource = JamResource::class;

    protected function getHeaderActions(): array
    {
        return JamResource::stateActions();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function mutateFormDataBeforeFill(array $data): array
    {
        /** @var Jam $jam */
        $jam = $this->getRecord();

        return [...$data, 'start_time' => $jam->startTimeForPeople(), 'end_time' => $jam->endTimeForPeople()];
    }

    /**
     * Saves through the app's action, so a changed date still tells people, and on the version the
     * form opened with, so two admins can't overwrite each other.
     *
     * @param  Jam  $record
     * @param  array<string, mixed>  $data
     */
    protected function handleRecordUpdate(Model $record, array $data): Model
    {
        $time = $data['start_time'] ?? null;
        $endTime = $data['end_time'] ?? null;

        try {
            return app(UpdateJam::class)->handle(auth()->user(), $record, (int) ($data['version'] ?? $record->version), [
                'name' => trim((string) $data['name']),
                'starts_on' => (string) $data['starts_on'],
                'start_time' => $time === null || $time === '' ? null : substr((string) $time, 0, 5),
                'end_time' => $endTime === null || $endTime === '' ? null : substr((string) $endTime, 0, 5),
                'venue_id' => $data['venue_id'] ?? null,
                'host_person_id' => $data['host_person_id'] ?? null,
                'description' => $data['description'] ?? null,
                'is_taking_names' => (bool) ($data['is_taking_names'] ?? false),
            ]);
        } catch (StaleVersion) {
            SavedSince::refuse('jam');
            $this->halt();
        }
    }
}
