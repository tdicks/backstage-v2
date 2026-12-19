<?php

use App\Enums\NoticeGroup;
use App\Models\User;

it('turns a group of phone notifications on from You', function (): void {
    config(['webpush.vapid.public_key' => 'BPublicKeyForTests']);
    $user = User::factory()->create();
    $this->actingAs($user);

    visit('/you')
        ->on()->mobile()
        ->click('a[href="/you/notifications"]')
        ->assertSee('Home always shows everything.')
        ->assertSee('Asks for you')
        ->click('[aria-label="Your sets on your phone"]')
        ->assertAttribute('[aria-label="Your sets on your phone"]', 'aria-checked', 'true')
        ->screenshot(filename: 'notification-settings')
        ->assertNoJavaScriptErrors();

    expect($user->fresh()->wantsOnPhone(NoticeGroup::Sets))->toBeTrue();
});
