<?php

use App\Actions\Jams\RunTheNight;
use App\Enums\JamStatus;
use App\Models\Jam;
use App\Support\RunningOrder;
use App\Support\Songbook\StandardSuggestions;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('songbook:suggest-standards', function (StandardSuggestions $standardSuggestions): void {
    $this->info($standardSuggestions->checkAll().' songs suggested as standards.');
})->purpose('Suggest songs played at enough jams in the last year as standards');

Schedule::command('songbook:suggest-standards')->dailyAt('04:10');

Artisan::command('jams:go-live', function (RunTheNight $night): void {
    Jam::query()
        ->where('status', JamStatus::Upcoming)
        ->whereDate('starts_on', today((string) config('app.jam_timezone')))
        ->get()
        ->filter(fn (Jam $jam): bool => RunningOrder::goesLiveAt($jam)->isPast())
        ->each(fn (Jam $jam) => $night->goLive($jam));
})->purpose("Put today's jams in session once it's their start time");

Schedule::command('jams:go-live')->everyMinute();
