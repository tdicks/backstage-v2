<?php

use App\Models\User;
use App\Support\Invites;
use Illuminate\Support\Facades\URL;

/** A path with its query, for visit(), from a full URL. */
function pathOf(string $url): string
{
    $parts = parse_url($url);

    return ($parts['path'] ?? '/').(isset($parts['query']) ? '?'.$parts['query'] : '');
}

it('lets someone join on their own and say what they play, then waits on the emailed link', function (): void {
    visit('/login')
        ->on()->mobile()
        ->click('Join Backstage')
        ->assertSee('For signing up to play at jams.')
        ->type('[autocomplete="name"]', 'Sam Taylor')
        ->type('[autocomplete="email"]', 'sam@example.com')
        ->type('[autocomplete="new-password"]', 'long enough')
        ->screenshot(filename: 'join')
        ->press('Join')
        ->assertSee("You're in, Sam")
        ->click('Bass')
        ->screenshot(filename: 'what-you-play')
        ->press('Done')
        ->assertSee('Check your email to finish joining')
        ->assertPathIs('/confirm-email')
        ->screenshot(filename: 'check-your-email')
        ->assertNoJavaScriptErrors();

    $user = User::query()->where('email', 'sam@example.com')->sole();
    expect($user->person->parts->pluck('key')->all())->toBe(['bass']);

});

it('finishes joining from the emailed link', function (): void {
    $user = User::factory()->unverified()->create(['email' => 'sam@example.com']);
    $link = URL::temporarySignedRoute('email.confirm', now()->addDay(), ['user' => $user->id, 'hash' => sha1('sam@example.com')]);

    visit(pathOf($link))
        ->on()->mobile()
        ->assertSee('Email confirmed')
        ->assertPathIs('/')
        ->assertNoJavaScriptErrors();
});

it('lets a newcomer join with an invite, no password, and go straight in, with a nudge on Home', function (): void {
    $jo = User::factory()->create(['name' => 'Jo Bloggs']);
    $jo->person->forceFill(['name' => 'Jo Bloggs'])->save();
    $token = app(Invites::class)->for($jo)['token'];

    visit('/join?invite='.$token)
        ->on()->mobile()
        ->assertSee('Jo Bloggs invited you')
        ->type('[autocomplete="name"]', 'Sam Taylor')
        ->type('[autocomplete="email"]', 'sam@example.com')
        ->assertMissing('[autocomplete="new-password"]')
        ->press('Join')
        ->assertSee("You're in, Sam")
        ->press('Done')
        ->assertSee('Welcome to Backstage, Sam')
        ->assertSee('Confirm your email')
        ->assertPathIs('/')
        ->screenshot(filename: 'invited-home')
        ->assertNoJavaScriptErrors();
});

it('shows a member their invite to scan', function (): void {
    $this->actingAs(User::factory()->create());

    visit('/you')
        ->on()->mobile()
        ->click('a[href="/you/invite"]')
        ->assertSee('Invite someone')
        ->assertPresent('[aria-label="QR code for your invite link"] svg')
        ->screenshot(filename: 'invite')
        ->assertNoJavaScriptErrors();
});
