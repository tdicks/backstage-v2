<?php

use App\Http\Controllers\Api\V1\AboutYouController;
use App\Http\Controllers\Api\V1\AccountController;
use App\Http\Controllers\Api\V1\AuthenticatedSessionController;
use App\Http\Controllers\Api\V1\CheckInController;
use App\Http\Controllers\Api\V1\DisplayController;
use App\Http\Controllers\Api\V1\DisplayLogoController;
use App\Http\Controllers\Api\V1\DisplayScreenController;
use App\Http\Controllers\Api\V1\HomeController;
use App\Http\Controllers\Api\V1\InviteController;
use App\Http\Controllers\Api\V1\JamAttendanceController;
use App\Http\Controllers\Api\V1\JamCalendarController;
use App\Http\Controllers\Api\V1\JamController;
use App\Http\Controllers\Api\V1\JamGoingController;
use App\Http\Controllers\Api\V1\MeController;
use App\Http\Controllers\Api\V1\MyPartsController;
use App\Http\Controllers\Api\V1\NotificationSettingsController;
use App\Http\Controllers\Api\V1\OpenPartsController;
use App\Http\Controllers\Api\V1\PartController;
use App\Http\Controllers\Api\V1\PasswordResetController;
use App\Http\Controllers\Api\V1\PeopleController;
use App\Http\Controllers\Api\V1\PersonPhotoController;
use App\Http\Controllers\Api\V1\PushSubscriptionController;
use App\Http\Controllers\Api\V1\RegisteredUserController;
use App\Http\Controllers\Api\V1\SearchController;
use App\Http\Controllers\Api\V1\SetController;
use App\Http\Controllers\Api\V1\SetHelperController;
use App\Http\Controllers\Api\V1\SetPlayingController;
use App\Http\Controllers\Api\V1\SetsController;
use App\Http\Controllers\Api\V1\SetSongController;
use App\Http\Controllers\Api\V1\SignUpController;
use App\Http\Controllers\Api\V1\SlotAskController;
use App\Http\Controllers\Api\V1\SlotInterestController;
use App\Http\Controllers\Api\V1\SongbookController;
use App\Http\Controllers\Api\V1\SongController;
use App\Http\Controllers\Api\V1\SongLookupController;
use App\Http\Controllers\Api\V1\SongPartController;
use App\Http\Controllers\Api\V1\SuggestionsController;
use App\Http\Controllers\Api\V1\SwapAskController;
use App\Http\Controllers\Api\V1\SwapBackController;
use App\Http\Controllers\Api\V1\TakeNameOffController;
use App\Http\Controllers\Api\V1\TipsController;
use App\Http\Controllers\Api\V1\TonightController;
use App\Http\Controllers\Api\V1\VenueController;
use App\Http\Controllers\Api\V1\WhoPlaysController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->middleware('throttle:api')->group(function (): void {
    Route::post('login', [AuthenticatedSessionController::class, 'store'])
        ->middleware('throttle:login')
        ->name('login');
    Route::post('register', [RegisteredUserController::class, 'store'])
        ->middleware('throttle:register')
        ->name('register');
    Route::post('forgot-password', [PasswordResetController::class, 'forgot'])->middleware('throttle:emails')->name('password.forgot');
    Route::post('reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:login')->name('password.reset');
    Route::get('invites/{token}', [InviteController::class, 'inviter'])->middleware('throttle:login')->name('invites.show');
    Route::get('display-logo', DisplayLogoController::class)->name('display-logo');
    Route::get('screens/{code}', DisplayScreenController::class)->where('code', '[A-Za-z0-9]{16,64}')->name('screens.show');

    /* What an account that still has to confirm its email can do. */
    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');
        Route::get('me', MeController::class)->name('me');
        Route::put('me/email', [AccountController::class, 'email'])->middleware('throttle:emails')->name('me.email.update');
        Route::delete('me/email/pending', [AccountController::class, 'cancelEmail'])->name('me.email.cancel');
        Route::put('me/parts', [MyPartsController::class, 'update'])->name('me.parts.update');
        Route::patch('me/about', [AboutYouController::class, 'update'])->name('me.about.update');
        Route::post('me/photo', [AboutYouController::class, 'storePhoto'])->middleware('throttle:10,1')->name('me.photo.store');
        Route::delete('me/photo', [AboutYouController::class, 'destroyPhoto'])->name('me.photo.destroy');
        Route::post('me/photo/back', [AboutYouController::class, 'restorePhoto'])->name('me.photo.restore');
        Route::post('me/parts', [MyPartsController::class, 'store'])->name('me.parts.store');
        Route::get('parts', [PartController::class, 'index'])->name('parts.index');
        Route::post('me/email/confirmation', [AccountController::class, 'resendConfirmation'])->middleware('throttle:emails')->name('me.email.confirmation');
    });

    Route::middleware(['auth:sanctum', 'confirmed'])->group(function (): void {
        Route::patch('me', [AccountController::class, 'update'])->name('me.update');
        Route::put('me/password', [AccountController::class, 'password'])->name('me.password.update');
        Route::get('me/invite', [InviteController::class, 'show'])->name('me.invite');
        Route::get('home', [HomeController::class, 'show'])->name('home');
        Route::post('home/seen', [HomeController::class, 'seen'])->name('home.seen');
        Route::get('open-parts', [OpenPartsController::class, 'show'])->name('open-parts');
        Route::get('me/notifications', [NotificationSettingsController::class, 'show'])->name('me.notifications.show');
        Route::put('me/notifications', [NotificationSettingsController::class, 'update'])->name('me.notifications.update');
        Route::put('me/tips', [TipsController::class, 'update'])->name('me.tips.update');
        Route::put('me/suggestions', [SuggestionsController::class, 'update'])->name('me.suggestions.update');
        Route::post('me/tips/seen', [TipsController::class, 'seen'])->name('me.tips.seen');
        Route::delete('me/tips/seen', [TipsController::class, 'again'])->name('me.tips.again');
        Route::post('me/push-subscriptions', [PushSubscriptionController::class, 'store'])->name('me.push-subscriptions.store');
        Route::delete('me/push-subscriptions', [PushSubscriptionController::class, 'destroy'])->name('me.push-subscriptions.destroy');

        Route::get('search', SearchController::class)->name('search');
        Route::get('sets', SetsController::class)->name('sets.index');
        Route::get('jams', [JamController::class, 'index'])->name('jams.index');
        Route::post('jams', [JamController::class, 'store'])->name('jams.store');
        Route::get('jams/{jam}', [JamController::class, 'show'])->name('jams.show');
        Route::patch('jams/{jam}', [JamController::class, 'update'])->name('jams.update');
        Route::delete('jams/{jam}', [JamController::class, 'destroy'])->name('jams.destroy');
        Route::get('jams/{jam}/calendar', JamCalendarController::class)->name('jams.calendar');
        Route::get('jams/{jam}/going', [JamGoingController::class, 'show'])->name('jams.going');
        Route::put('jams/{jam}/attendance', JamAttendanceController::class)->name('jams.attendance.update');
        Route::put('jams/{jam}/here', [CheckInController::class, 'storeYou'])->name('jams.here.you.store');
        Route::delete('jams/{jam}/here', [CheckInController::class, 'destroyYou'])->name('jams.here.you.destroy');
        Route::post('jams/{jam}/here/guests', [CheckInController::class, 'guest'])->name('jams.here.guest');
        Route::put('jams/{jam}/here/{person}', [CheckInController::class, 'store'])->name('jams.here.store');
        Route::delete('jams/{jam}/here/{person}', [CheckInController::class, 'destroy'])->name('jams.here.destroy');

        Route::prefix('jams/{jam}/tonight')->name('tonight.')->controller(TonightController::class)->group(function (): void {
            Route::post('start', 'start')->name('start');
            Route::delete('start', 'unstart')->name('unstart');
            Route::post('finish', 'finish')->name('finish');
            Route::delete('finish', 'reopen')->name('reopen');
            Route::post('next', 'next')->name('next');
            Route::post('skip', 'skip')->name('skip');
            Route::post('end-set', 'endSet')->name('end-set');
            Route::post('back/{setSong}', 'back')->name('back');
            Route::put('running-order', 'arrange')->name('running-order');
            Route::post('sets/{set}/on-now', 'putOnNow')->name('on-now');
            Route::put('sets/{set}/aim', 'aim')->name('aim');
            Route::post('sets/{set}/start', 'startSet')->name('start-set');
            Route::delete('stage', 'clearStage')->name('clear-stage');
            Route::post('sets/{set}/finish', 'finishSet')->name('finish-set');
            Route::post('sets/{set}/back-on-stage', 'backOnStage')->name('back-on-stage');
            Route::post('free-jams', 'addFreeJam')->name('free-jams.store');
            Route::put('free-jams/{set}', 'updateFreeJam')->name('free-jams.update');
            Route::delete('free-jams/{set}', 'removeFreeJam')->name('free-jams.destroy');
            Route::post('free-jams/{set}/restore', 'restoreFreeJam')->withTrashed()->name('free-jams.restore');
            Route::put('sets/{set}/skipped', 'skipSet')->name('skip-set');
            Route::delete('sets/{set}/skipped', 'bringBack')->name('bring-back');
            Route::put('sets/{set}/played', 'setPlayed')->name('set-played');
            Route::post('sets/{set}/not-played', 'setNotPlayed')->name('set-not-played');
            Route::post('sets/{set}/reset', 'resetSet')->name('reset-set');
            Route::post('sets/{set}/restore', 'restoreSet')->name('restore-set');
        });

        Route::post('jams/{jam}/sets', [SetController::class, 'store'])->name('sets.store');
        Route::post('sets', [SetController::class, 'plan'])->name('sets.plan');
        Route::get('sets/{set}', [SetController::class, 'show'])->name('sets.show');
        Route::get('sets/{set}/playing', [SetPlayingController::class, 'show'])->name('sets.playing');
        Route::put('sets/{set}/jam', [SetController::class, 'putOnJam'])->name('sets.jam.update');
        Route::delete('sets/{set}/jam', [SetController::class, 'takeOffJam'])->name('sets.jam.destroy');
        Route::patch('sets/{set}', [SetController::class, 'update'])->name('sets.update');
        Route::delete('sets/{set}', [SetController::class, 'destroy'])->name('sets.destroy');
        Route::post('sets/{set}/restore', [SetController::class, 'restore'])->withTrashed()->name('sets.restore');
        Route::put('sets/{set}/owner', [SetController::class, 'handOver'])->name('sets.owner.update');
        Route::post('sets/{set}/helpers', [SetHelperController::class, 'store'])->name('sets.helpers.store');
        Route::delete('sets/{set}/helpers/{person}', [SetHelperController::class, 'destroy'])->name('sets.helpers.destroy');

        Route::post('sets/{set}/songs', [SetSongController::class, 'store'])->name('set-songs.store');
        Route::put('sets/{set}/song-order', [SetSongController::class, 'reorder'])->name('sets.song-order');
        Route::patch('set-songs/{setSong}', [SetSongController::class, 'update'])->name('set-songs.update');
        Route::post('set-songs/{setSong}/move', [SetSongController::class, 'move'])->name('set-songs.move');
        Route::delete('set-songs/{setSong}', [SetSongController::class, 'destroy'])->name('set-songs.destroy');
        Route::post('set-songs/{setSong}/restore', [SetSongController::class, 'restore'])->withTrashed()->name('set-songs.restore');
        Route::put('set-songs/{setSong}/played', [SetSongController::class, 'played'])->name('set-songs.played');
        Route::delete('set-songs/{setSong}/played', [SetSongController::class, 'notPlayed'])->name('set-songs.not-played');
        Route::post('set-songs/{setSong}/parts', [SongPartController::class, 'store'])->name('set-songs.parts.store');
        Route::delete('slots/{slot}', [SongPartController::class, 'destroy'])->name('slots.destroy');
        Route::post('slots/{slot}/restore', [SongPartController::class, 'restore'])->withTrashed()->name('slots.restore');

        Route::get('songs', [SongController::class, 'index'])->name('songs.index');
        Route::post('songs', [SongController::class, 'store'])->name('songs.store');
        Route::get('songbook', [SongbookController::class, 'index'])->name('songbook.index');
        Route::prefix('songs/{song}')->whereNumber('song')->name('songs.')->controller(SongbookController::class)->group(function (): void {
            Route::get('', 'show')->name('show');
            Route::patch('', 'update')->name('update');
            Route::put('usual-parts', 'usualParts')->name('usual-parts');
            Route::put('my-parts', 'myParts')->name('my-parts');
            Route::put('standard', 'markStandard')->name('standard');
            Route::delete('standard', 'notStandard')->name('not-standard');
        });
        Route::get('songs/deezer', [SongLookupController::class, 'songs'])->middleware('throttle:lookups')->name('songs.deezer');
        Route::get('artists', [SongLookupController::class, 'artists'])->middleware('throttle:lookups')->name('artists.index');
        Route::get('people', [PeopleController::class, 'index'])->name('people.index');
        Route::get('people/everyone', [PeopleController::class, 'directory'])->name('people.directory');
        Route::get('people/{person}', [PeopleController::class, 'show'])->whereNumber('person')->name('people.show');
        Route::get('people/{person}/photo', PersonPhotoController::class)->name('people.photo');

        Route::get('displays', [DisplayController::class, 'index'])->name('displays.index');
        Route::get('venues', [VenueController::class, 'index'])->name('venues.index');
        Route::post('venues', [VenueController::class, 'store'])->name('venues.store');
        Route::patch('venues/{venue}', [VenueController::class, 'update'])->name('venues.update');

        Route::post('slots/{slot}/sign-up', SignUpController::class)->name('slots.sign-up');
        Route::post('slots/{slot}/take-name-off', TakeNameOffController::class)->name('slots.take-name-off');
        Route::post('slots/{slot}/swap-back', SwapBackController::class)->name('slots.swap-back');
        Route::get('slots/{slot}/picks', [WhoPlaysController::class, 'picks'])->name('slots.picks');
        Route::post('slots/{slot}/put-on', [WhoPlaysController::class, 'putOn'])->name('slots.put-on');
        Route::post('slots/{slot}/asks', [WhoPlaysController::class, 'ask'])->name('slots.asks.store');
        Route::delete('slot-asks/{slotAsk}', [SlotAskController::class, 'destroy'])->name('slot-asks.destroy');
        Route::post('slot-asks/{slotAsk}/restore', [SlotAskController::class, 'restore'])->withTrashed()->name('slot-asks.restore');
        Route::post('slot-asks/{slotAsk}/accept', [SlotAskController::class, 'accept'])->withTrashed()->name('slot-asks.accept');
        Route::post('slot-asks/{slotAsk}/decline', [SlotAskController::class, 'decline'])->withTrashed()->name('slot-asks.decline');
        Route::post('slots/{slot}/swap-asks', [SwapAskController::class, 'store'])->name('slots.swap-asks.store');
        Route::post('slots/{slot}/interest', [SlotInterestController::class, 'store'])->name('slots.interest.store');
        Route::delete('slots/{slot}/interest', [SlotInterestController::class, 'destroy'])->name('slots.interest.destroy');
        Route::delete('swap-asks/{swapAsk}', [SwapAskController::class, 'destroy'])->withTrashed()->name('swap-asks.destroy');
        Route::post('swap-asks/{swapAsk}/restore', [SwapAskController::class, 'restore'])->withTrashed()->name('swap-asks.restore');
        Route::post('swap-asks/{swapAsk}/accept', [SwapAskController::class, 'accept'])->withTrashed()->name('swap-asks.accept');
        Route::post('swap-asks/{swapAsk}/decline', [SwapAskController::class, 'decline'])->withTrashed()->name('swap-asks.decline');
        Route::post('swap-asks/{swapAsk}/take-back', [SwapAskController::class, 'takeBack'])->withTrashed()->name('swap-asks.take-back');
    });
});
