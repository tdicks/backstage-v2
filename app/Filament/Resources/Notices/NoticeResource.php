<?php

namespace App\Filament\Resources\Notices;

use App\Filament\Resources\Notices\Pages\ListNotices;
use App\Models\Notice;
use BackedEnum;
use Filament\Resources\Resource;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\TernaryFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use UnitEnum;

/**
 * Back office › Notices: what each member was told under "Since you last looked", newest first,
 * to answer "why did I get this?" or "was I told?". Read-only (agreed 2026-12-28): notices are only
 * sent by `App\Support\Notices`.
 */
class NoticeResource extends Resource
{
    protected static ?string $model = Notice::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedBell;

    protected static string|UnitEnum|null $navigationGroup = 'People';

    protected static ?int $navigationSort = 3;

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with('person'))
            ->defaultSort('created_at', 'desc')
            ->columns([
                TextColumn::make('person.name')
                    ->label('Told')
                    ->weight('semibold')
                    ->searchable(),
                TextColumn::make('text')
                    ->label('Notice')
                    ->state(fn (Notice $record): string => $record->type->text($record->data ?? []))
                    ->wrap(),
                TextColumn::make('created_at')
                    ->label('When')
                    ->dateTime('D j M H:i', (string) config('app.jam_timezone'))
                    ->sortable(),
                TextColumn::make('read_at')
                    ->label('Cleared')
                    ->dateTime('D j M H:i', (string) config('app.jam_timezone'))
                    ->placeholder('Not yet')
                    ->visibleFrom('md'),
            ])
            ->filters([
                TernaryFilter::make('cleared')
                    ->label('Cleared')
                    ->queries(
                        true: fn (Builder $query): Builder => $query->whereNotNull('read_at'),
                        false: fn (Builder $query): Builder => $query->whereNull('read_at'),
                    ),
            ]);
    }

    public static function canCreate(): bool
    {
        return false;
    }

    public static function getPages(): array
    {
        return ['index' => ListNotices::route('/')];
    }
}
