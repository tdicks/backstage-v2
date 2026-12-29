<?php

namespace App\Filament\Resources\Users\Schemas;

use App\Models\User;
use Filament\Infolists\Components\TextEntry;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;

/** One member: their account, what they play and who they've brought in. */
class UserInfolist
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Account')
                    ->columns(['md' => 2])
                    ->schema([
                        TextEntry::make('name'),
                        TextEntry::make('email'),
                        TextEntry::make('pending_email')->label('Changing email to')->placeholder('—'),
                        TextEntry::make('created_at')->label('Joined')->date('j M Y'),
                        TextEntry::make('email_verified_at')->label('Email confirmed')->date('j M Y')->placeholder('Not yet'),
                        TextEntry::make('invitedBy.name')->label('Invited by')->placeholder('—'),
                        TextEntry::make('removed_at')->label('Removed')->date('j M Y')->placeholder('—'),
                    ]),
                Section::make('At jams')
                    ->columns(['md' => 2])
                    ->schema([
                        TextEntry::make('plays')
                            ->state(fn (User $record): string => $record->person->parts()->orderBy('position')->pluck('name')->join(', '))
                            ->placeholder('Not said yet'),
                        TextEntry::make('person.bio')->label('About them')->placeholder('Not said yet'),
                        TextEntry::make('person.show_in_people')
                            ->label('In People')
                            ->state(fn (User $record): string => match (true) {
                                $record->person->isHidden() => 'Hidden from lists (a test account): only admins see them',
                                $record->person->show_in_people => 'Shown',
                                default => 'Turned off by them',
                            }),
                        TextEntry::make('invited')
                            ->label('People they invited')
                            ->state(fn (User $record): string => User::query()->where('invited_by_user_id', $record->id)->orderBy('name')->pluck('name')->join(', '))
                            ->placeholder('No one yet'),
                    ]),
            ]);
    }
}
