<?php

use App\Support\AppBuild;

it('serves the app shell for the five places and deeper links', function (string $path): void {
    $this->withoutVite()->get($path)
        ->assertOk()
        ->assertSee('<div id="app">', escape: false);
})->with(['/', '/jams', '/my-sets', '/sets', '/sets/5', '/songbook', '/you', '/jams/12/sets']);

it('shows Backstage loading before the app’s code arrives, on the desk’s colour (agreed 2026-12-29)', function (): void {
    $this->withoutVite()->get('/jams')
        ->assertOk()
        ->assertSeeInOrder(['<style>', 'background: #34567f', '</style>', '<div id="app">', 'class="first-load" role="status"', 'Backstage', 'Loading…'], escape: false);
});

it('does not serve the app shell for unknown api paths', function (): void {
    $this->getJson('/api/v1/nothing-here')->assertNotFound();
});

it('does not serve the app shell for build files that are gone after a deploy', function (): void {
    $this->withoutVite()->get('/build/assets/you-B2MrA4Kx.js')->assertNotFound();
});

it('says which build is live, in the shell and on every response', function (): void {
    AppBuild::set(null);
    $build = AppBuild::id();

    $this->get('/jams')->assertOk()->assertSee('<meta name="app-build" content="'.$build.'">', false)->assertHeader('X-App-Build', $build);
    $this->getJson('/api/v1/me')->assertHeader('X-App-Build', $build);
    $this->get('/up')->assertHeader('X-App-Build', $build);
});
