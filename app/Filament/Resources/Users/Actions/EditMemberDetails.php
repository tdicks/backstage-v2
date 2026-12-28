<?php

namespace App\Filament\Resources\Users\Actions;

use App\Actions\People\UpdateMember;
use App\Filament\Resources\Refusal;
use App\Http\Requests\Api\V1\UpdateAboutYouRequest;
use App\Models\Part;
use App\Models\User;
use Filament\Actions\Action;
use Filament\Forms\Components\CheckboxList;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Notifications\Notification;
use Illuminate\Support\Facades\DB;

/**
 * Back office › Members › Edit details: what the member changes themselves on You (name, about,
 * Show me in People, the parts they play), through the same action, plus an email fix that sends
 * a confirm link to the new address.
 */
class EditMemberDetails
{
    public static function make(): Action
    {
        return Action::make('editDetails')
            ->label('Edit details')
            ->icon('heroicon-o-pencil-square')
            ->visible(fn (User $record): bool => ! $record->isRemoved())
            ->fillForm(fn (User $record): array => [
                'name' => $record->name,
                'email' => $record->email,
                'bio' => $record->person->bio,
                'show_in_people' => $record->person->show_in_people,
                'part_ids' => $record->person->parts()->pluck('parts.id')->all(),
            ])
            ->schema([
                TextInput::make('name')->required()->maxLength(60),
                TextInput::make('email')->required()->email()->maxLength(255)
                    ->helperText('A new address needs confirming: a confirm link goes to it.'),
                Textarea::make('bio')->label('About them')->maxLength(UpdateAboutYouRequest::BIO_LENGTH)->rows(3),
                Toggle::make('show_in_people')->label('Show them in People'),
                CheckboxList::make('part_ids')
                    ->label('Parts they play')
                    ->options(fn (): array => Part::query()->where('is_active', true)->orderBy('position')->pluck('name', 'id')->all())
                    ->columns(3),
            ])
            ->modalSubmitActionLabel('Save')
            ->action(function (User $record, array $data, Action $action, UpdateMember $members): void {
                Refusal::show($action, fn () => DB::transaction(function () use ($record, $data, $members): void {
                    $members->rename($record, $data['name']);
                    $members->about($record->person, ['bio' => $data['bio'] ?? null, 'show_in_people' => (bool) $data['show_in_people']]);
                    $members->parts($record->person, array_map('intval', $data['part_ids'] ?? []));
                    $members->correctEmail($record, $data['email']);
                }));

                Notification::make()->title("Saved {$record->name}’s details")->success()->send();
            });
    }
}
