<?php

use App\Http\Controllers\Api\V1\AuthenticatedSessionController;
use App\Http\Controllers\Api\V1\JamAttendanceController;
use App\Http\Controllers\Api\V1\JamController;
use App\Http\Controllers\Api\V1\MeController;
use App\Http\Controllers\Api\V1\SignUpController;
use App\Http\Controllers\Api\V1\TakeNameOffController;
use App\Http\Controllers\Api\V1\VenueController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->middleware('throttle:api')->group(function (): void {
    Route::post('login', [AuthenticatedSessionController::class, 'store'])
        ->middleware('throttle:login')
        ->name('login');

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');
        Route::get('me', MeController::class)->name('me');

        Route::get('jams', [JamController::class, 'index'])->name('jams.index');
        Route::post('jams', [JamController::class, 'store'])->name('jams.store');
        Route::get('jams/{jam}', [JamController::class, 'show'])->name('jams.show');
        Route::patch('jams/{jam}', [JamController::class, 'update'])->name('jams.update');
        Route::delete('jams/{jam}', [JamController::class, 'destroy'])->name('jams.destroy');
        Route::put('jams/{jam}/attendance', JamAttendanceController::class)->name('jams.attendance.update');

        Route::get('venues', [VenueController::class, 'index'])->name('venues.index');
        Route::post('venues', [VenueController::class, 'store'])->name('venues.store');
        Route::patch('venues/{venue}', [VenueController::class, 'update'])->name('venues.update');

        Route::post('slots/{slot}/sign-up', SignUpController::class)->name('slots.sign-up');
        Route::post('slots/{slot}/take-name-off', TakeNameOffController::class)->name('slots.take-name-off');
    });
});
