<?php

it('serves the app shell for the five places and deeper links', function (string $path): void {
    $this->withoutVite()->get($path)
        ->assertOk()
        ->assertSee('<div id="app"></div>', escape: false);
})->with(['/', '/jams', '/my-sets', '/songbook', '/you', '/jams/12/sets']);

it('does not serve the app shell for unknown api paths', function (): void {
    $this->getJson('/api/v1/nothing-here')->assertNotFound();
});

it('does not serve the app shell for build files that are gone after a deploy', function (): void {
    $this->withoutVite()->get('/build/assets/you-B2MrA4Kx.js')->assertNotFound();
});
