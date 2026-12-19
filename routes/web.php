<?php

use Illuminate\Support\Facades\Route;

/*
 * Every non-API path is handed to the React app, which does its own routing.
 */
Route::view('/{path?}', 'app')
    ->where('path', '^(?!api/|sanctum/|build/|up$).*')
    ->name('app');
