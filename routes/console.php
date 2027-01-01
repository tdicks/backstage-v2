<?php

use App\Actions\Sheet\NudgeInterested;
use App\Actions\Songbook\LookUpSongDetails;
use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\SlotInterest;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('jams:close-past', function (): void {
    // A jam is only started by hand (user decision 2026-12-30), so one nobody started would sit in
    // "coming up" for ever: once its day is over it's finished, with sign-ups closed.
    $closed = Jam::query()
        ->where('status', JamStatus::Upcoming)
        ->whereDate('starts_on', '<', today((string) config('app.jam_timezone')))
        ->update(['status' => JamStatus::Finished, 'is_taking_names' => false, 'updated_at' => now()]);
    SlotInterest::clearFinishedJams();
    $this->info($closed.' jams closed');
})->purpose('Finish jams nobody started once their day is over');

// Nothing runs every minute: the app scales to zero on Laravel Cloud (user decision 2026-12-30).
Schedule::command('jams:close-past')->dailyAt('04:17')->timezone((string) config('app.jam_timezone'));

Artisan::command('songs:look-up-details', function (LookUpSongDetails $details): void {
    $this->info($details->next().' songs checked');
})->purpose('Fill in the year and genres of songs not yet checked, from Deezer');

Schedule::command('songs:look-up-details')->dailyAt('04:17')->timezone((string) config('app.jam_timezone'))->withoutOverlapping();

Artisan::command('interest:nudge', function (NudgeInterested $nudge): void {
    $this->info($nudge->handle().' reminders sent');
})->purpose('Remind people of free parts they said they might play, nearer the jam');

// The second daily run (user decision 2026-12-31): midday, when a reminder is welcome.
Schedule::command('interest:nudge')->dailyAt('12:17')->timezone((string) config('app.jam_timezone'))->withoutOverlapping();
