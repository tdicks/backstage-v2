<?php

use App\Models\User;

it('leaves the header off phones, where the bottom bar says where you are', function (): void {
    $this->actingAs(User::factory()->create());

    visit('/my-sets')
        ->on()->mobile()
        ->assertSee('No sets yet')
        ->assertDontSee('Backstage')
        ->assertNoJavaScriptErrors();
});

it('keeps the header on wide screens', function (): void {
    $this->actingAs(User::factory()->create());

    visit('/my-sets')
        ->assertSee('No sets yet')
        ->assertSee('Backstage')
        ->assertNoJavaScriptErrors();
});
