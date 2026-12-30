<?php

use App\Actions\Jams\RunTheNight;
use App\Actions\Songbook\LookUpSongDetails;
use App\Enums\JamStatus;
use App\Models\Jam;
use App\Support\RunningOrder;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('jams:go-live', function (RunTheNight $night): void {
    Jam::query()
        ->where('status', JamStatus::Upcoming)
        ->whereDate('starts_on', today((string) config('app.jam_timezone')))
        ->get()
        ->filter(fn (Jam $jam): bool => RunningOrder::goesLiveAt($jam)->isPast())
        ->each(fn (Jam $jam) => $night->goLive($jam));
})->purpose("Put today's jams in session once it's their start time");

Schedule::command('jams:go-live')->everyMinute();

Artisan::command('songs:look-up-details', function (LookUpSongDetails $details): void {
    $this->info($details->next().' songs checked');
})->purpose('Fill in the year and genres of songs not yet checked, from Deezer');

Schedule::command('songs:look-up-details')->dailyAt('04:17')->timezone((string) config('app.jam_timezone'))->withoutOverlapping();
