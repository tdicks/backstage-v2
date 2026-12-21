<?php

use App\Models\User;
use App\Support\AppBuild;

afterEach(fn () => AppBuild::set(null));

it('offers Reload once a new version is live, and loads it', function (): void {
    AppBuild::set('build-one');
    $this->actingAs(User::factory()->create());

    $page = visit('/my-sets')
        ->on()->mobile()
        ->assertSee('No sets yet')
        ->assertDontSee('New version');

    AppBuild::set('build-two');

    $page->click('a[href="/songbook"]:visible')
        ->assertSee('New version')
        ->screenshot(filename: 'new-version')
        ->click('button:text-is("Reload"):visible')
        ->assertDontSee('New version')
        ->assertAttribute('meta[name="app-build"]', 'content', 'build-two')
        ->assertNoJavaScriptErrors();
});
