<?php

use App\Http\Controllers\Web\EmailLinkController;
use Illuminate\Support\Facades\Route;

/*
 * The links in account emails: confirm an email, or switch to a new one.
 */
Route::get('email/confirm/{user}/{hash}', [EmailLinkController::class, 'confirm'])->name('email.confirm');
Route::get('email/change/{user}/{hash}', [EmailLinkController::class, 'change'])->name('email.change');

/*
 * Every non-API path is handed to the React app, which does its own routing.
 */
Route::view('/{path?}', 'app')
    ->where('path', '^(?!api/|sanctum/|build/|email/|admin(/|$)|filament/|livewire|up$).*')
    ->name('app');
