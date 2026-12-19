<?php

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
