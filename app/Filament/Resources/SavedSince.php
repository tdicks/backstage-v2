<?php

namespace App\Filament\Resources;

use Filament\Actions\Action;
use Filament\Forms\Components\Hidden;
use Filament\Notifications\Notification;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * Back office edit forms refuse to save over a change someone made after the form was opened,
 * instead of quietly overwriting it (agreed 2026-12-21, no locks). Records with a `version` use
 * that through their app action; the rest compare `updated_at` with when the form was filled.
 */
class SavedSince
{
    public const FIELD = 'opened_at';

    /** Remembers when the record was last saved, as the form opens. */
    public static function field(): Hidden
    {
        return Hidden::make(self::FIELD)
            ->afterStateHydrated(fn (Hidden $component, ?Model $record) => $component->state($record?->getAttribute('updated_at')?->toIso8601String()));
    }

    /**
     * Stops the save, with a message, if the record was saved after the form opened.
     *
     * @param  array<string, mixed>  $data
     */
    public static function check(Action $action, Model $record, array $data, string $thing): void
    {
        $openedAt = $data[self::FIELD] ?? null;
        $savedAt = $record->newQuery()->whereKey($record->getKey())->value('updated_at');

        if (! is_string($openedAt) || $savedAt === null || ! Carbon::parse($savedAt)->greaterThan(Carbon::parse($openedAt))) {
            return;
        }

        self::refuse($thing);
        $action->halt();
    }

    /** "Someone saved this song after you opened it…" */
    public static function refuse(string $thing): void
    {
        Notification::make()
            ->title("Someone saved this {$thing} after you opened it")
            ->body('Close and open it again to see their changes.')
            ->danger()
            ->persistent()
            ->send();
    }
}
