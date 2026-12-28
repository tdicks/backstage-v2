<?php

namespace App\Filament\Resources;

use Closure;
use Filament\Actions\Action;
use Filament\Notifications\Notification;
use Illuminate\Validation\ValidationException;

/**
 * Back office changes go through the app's actions, which refuse what the app refuses ("Valerie
 * by Amy Winehouse is already in the songbook"). This shows that refusal as a message and keeps
 * the form open, so the admin can fix it.
 */
class Refusal
{
    /**
     * @template TResult
     *
     * @param  Closure(): TResult  $change
     * @return TResult
     */
    public static function show(Action $action, Closure $change): mixed
    {
        try {
            return $change();
        } catch (ValidationException $refused) {
            Notification::make()->title((string) collect($refused->errors())->flatten()->first())->danger()->send();
            $action->halt();
        }
    }
}
