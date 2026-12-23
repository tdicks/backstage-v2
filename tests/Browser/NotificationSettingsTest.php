<?php

use App\Enums\NoticeGroup;
use App\Models\User;

it('turns a group of phone notifications off from You', function (): void {
    config(['webpush.vapid.public_key' => 'BPublicKeyForTests']);
    $user = User::factory()->create();
    $this->actingAs($user);

    visit('/you')
        ->on()->mobile()
        ->click('a[href="/you/notifications"]')
        ->assertSee('Home always shows everything.')
        ->assertSee('Asks for you')
        ->click('[aria-label="Your sets on your phone"]')
        ->assertAttribute('[aria-label="Your sets on your phone"]', 'aria-checked', 'false')
        ->screenshot(filename: 'notification-settings')
        ->assertNoJavaScriptErrors();

    expect($user->fresh()->wantsOnPhone(NoticeGroup::Sets))->toBeFalse();
});

it('keeps the page at full size: 44px taps, 14px text, and the switch knob centred in its track', function (): void {
    $this->actingAs(User::factory()->create());

    $page = visit('/you/notifications')->on()->mobile();
    $page->assertPresent('[role="switch"]');

    $sizes = $page->script(<<<'JS'
        (() => {
            const box = (element) => element.getBoundingClientRect();
            const button = document.querySelector('[role="switch"]');
            const track = box(button.firstElementChild);
            const knob = box(button.firstElementChild.firstElementChild);

            return {
                root: getComputedStyle(document.documentElement).fontSize,
                body: getComputedStyle(document.body).fontSize,
                tap: Math.round(box(button).height),
                above: Math.round(knob.top - track.top),
                below: Math.round(track.bottom - knob.bottom),
            };
        })()
    JS);

    expect($sizes)->toBe(['root' => '16px', 'body' => '14px', 'tap' => 44, 'above' => 3, 'below' => 3]);
});
