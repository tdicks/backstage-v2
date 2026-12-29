<?php

use App\Models\Song;
use App\Models\User;

it('says it can’t reach Backstage on a page opened with no signal, never a blank page, and loads once the signal’s back (agreed 2026-12-29)', function (): void {
    $this->actingAs(User::factory()->create());
    Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder']);

    $page = visit('/sets')
        ->on()->mobile()
        ->assertSee('No sets yet');

    $page->script('window.dispatchEvent(new Event("offline"))');

    $page->click('a[href="/songbook"]:visible')
        ->assertSee('Can’t reach Backstage')
        ->assertSee('This page loads by itself when the signal’s back.')
        ->assertDontSee('Superstition');

    $page->script('window.dispatchEvent(new Event("online"))');

    $page->assertSee('Superstition')
        ->assertDontSee('Can’t reach Backstage')
        ->assertNoJavaScriptErrors();
});
