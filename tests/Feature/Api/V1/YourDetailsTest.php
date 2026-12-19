<?php

use App\Models\User;
use App\Notifications\Account\ConfirmNewEmail;
use App\Notifications\Account\EmailChanged;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;

beforeEach(fn () => Notification::fake());

it('changes the name you go by, on the sheet too', function (): void {
    $sam = User::factory()->create();

    $this->actingAs($sam)->patchJson(route('api.v1.me.update'), ['name' => ' Sam T '])->assertOk()->assertJsonPath('data.name', 'Sam T');

    expect($sam->fresh()->person->name)->toBe('Sam T');
});

it('only switches to a new email once its link is tapped, and tells the old address', function (): void {
    $sam = User::factory()->create(['email' => 'sam@example.com']);

    $this->actingAs($sam)->putJson(route('api.v1.me.email.update'), ['email' => 'Sam.T@Example.com'])
        ->assertOk()
        ->assertJsonPath('data.email', 'sam@example.com')
        ->assertJsonPath('data.pending_email', 'sam.t@example.com');
    Notification::assertSentOnDemand(ConfirmNewEmail::class, fn (ConfirmNewEmail $email, array $channels, AnonymousNotifiable $to): bool => $to->routes['mail'] === 'sam.t@example.com');

    $link = URL::temporarySignedRoute('email.change', now()->addDay(), ['user' => $sam->id, 'hash' => sha1('sam.t@example.com')]);
    $this->get($link)->assertRedirect('/you/details?email=changed');

    expect($sam->fresh())->email->toBe('sam.t@example.com')->pending_email->toBeNull();
    Notification::assertSentOnDemand(EmailChanged::class, fn (EmailChanged $email, array $channels, AnonymousNotifiable $to): bool => $to->routes['mail'] === 'sam@example.com');
});

it('keeps the current email when the change is cancelled', function (): void {
    $sam = User::factory()->create(['email' => 'sam@example.com', 'pending_email' => 'sam.t@example.com']);

    $this->actingAs($sam)->deleteJson(route('api.v1.me.email.cancel'))->assertOk()->assertJsonPath('data.pending_email', null);

    $link = URL::temporarySignedRoute('email.change', now()->addDay(), ['user' => $sam->id, 'hash' => sha1('sam.t@example.com')]);
    $this->get($link)->assertRedirect('/you/details?link=expired');
    expect($sam->fresh()->email)->toBe('sam@example.com');
});

it("won't take an email another account uses", function (): void {
    User::factory()->create(['email' => 'jo@example.com']);
    $sam = User::factory()->create();

    $this->actingAs($sam)->putJson(route('api.v1.me.email.update'), ['email' => 'Jo@example.com'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email' => "There's already an account for jo@example.com."]);
});
