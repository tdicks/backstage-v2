<?php

use App\Models\User;

it('opens the back office for an admin', function (): void {
    $this->actingAs(User::factory()->admin()->create())
        ->get('/admin')
        ->assertOk()
        ->assertSee('Backstage admin');
});

it('keeps members out of the back office', function (): void {
    $this->actingAs(User::factory()->create())->get('/admin')->assertForbidden();
    $this->actingAs(User::factory()->admin()->unverified()->create())->get('/admin')->assertForbidden();
});

it('sends someone logged out to the admin log-in, not the app', function (): void {
    $this->get('/admin')->assertRedirect('/admin/login');
    $this->get('/admin/login')->assertOk()->assertDontSee('id="app"', false);
});

it("draws admins' initials itself instead of sending names to an avatar service", function (): void {
    $this->actingAs(User::factory()->admin()->create(['name' => 'Sam Taylor']))
        ->get('/admin')
        ->assertOk()
        ->assertSee('data:image/svg+xml;base64,', false)
        ->assertDontSee('ui-avatars.com', false);
});

it('has a way back to the app from the back office', function (): void {
    $this->actingAs(User::factory()->admin()->create())
        ->get('/admin')
        ->assertSee('Back to Backstage');
});
